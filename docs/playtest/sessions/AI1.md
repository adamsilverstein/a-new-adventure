# Observation sheet - AI1

> **Honesty note:** This session was played by an AI (Claude) acting as a stranger, not a human. It drove a headless Chromium (muted, 1280x720) through a Playwright script and looked at screenshots between commands. No reaction-time realism: the headless page rendered at about 7 fps, each look at a screenshot took several seconds, and **the game kept running (unpaused) while it was thinking**, so several hits and at least one death happened between screenshots. Treat combat difficulty and death timing as unreliable. Navigation, UI readability, and what the game communicates are more trustworthy. Persona: seasoned roguelite player (Hades, Rogue Legacy, Dead Cells), keyboard-first, impatient with menus. Doesn't score for the gate.

## Session

| | |
|---|---|
| Session | AI1 (does not score) |
| Date | 2026-11-02 |
| Build (commit or itch.io version) | release build from main @ fc7ac3d (scratchpad playtest-build), served with vite preview |
| Input | keyboard only (WASD, J attack, Space dash, E interact, M map, Esc pause, F8 export) |
| Browser and OS | Headless Chromium (Playwright), macOS, ~7 fps |
| Recorded | no (screenshots only, 103 of them) |
| Plays roguelites (which ones, in their words) | "Hades, Rogue Legacy, Dead Cells" (persona) |
| Knows Adam? | n/a (AI) |
| Stopped at | ~15:00 wall clock because: chose to (8 generations played, enough evidence; forest unreachable for this driver) |
| Hints given | none |
| Director minutes (prep + call + notes) | n/a |

## Gate check

### A. Dash-smash unprompted

| | |
|---|---|
| Happened? | yes for smash, no for dash-smash (telemetry `dashSmashed: false`) |
| First time | ~00:57 (run 1) |
| What it looked like | Smashed a village pot that wasn't in the way before going anywhere. Gen 7: smashed barrels in a corridor, then hacked down a cracked wall because there was a chest behind it. Gen 8: walked a line through the village smashing every pot for coins, then banked them. |
| Was anything requiring it? (enemy present, blocked path, a hint) | No for the village pots. The cracked wall had a visible chest behind it (a lure, not a block). |
| How many separate times | 3 bouts (gen 1, gen 7, gen 8) |

### B. Run 2

| | |
|---|---|
| Died (first death) at | 02:15 (market street, killed by a rusher seconds after entering) |
| What they said about changes after death (live, before the questions) | "Flowers on the doorstep for Aldric - cute. The north exit now has a broken wall tell, so the rooms reshuffle per heir. OK, I'm going to look." |
| Pressed "Continue as <heir>"? | yes, all 7 times |
| Time from death to Continue | 5.0 s (`gate.deathToContinueMs` 4979) |
| What they did at the prompt (read the card, waited, pressed at once) | Read the card, then pressed Enter. Later deaths: 5-21 s. |
| Did they go and look at a changed room? | yes (gen 2 market street "opened wall", gen 5 well yard "flooded", gen 6 well yard "overgrown") |
| Which room, and how did they get there | Gen 2: saw the changed tell on the village board/door, walked straight to the north exit. Gen 5: map showed Well yard tagged, went west on purpose. |
| Did they say it was changed, in their words? | "The yard is a pond now. Where my last heir died it says the place feels quieter. That's a nice touch." |

### C. M2: the forest across generations

| | |
|---|---|
| Route at the woodcutter camp (run 1 / 2 / 3) | never reached the woodcutter camp |
| Run 2: entered a changed forest room? | no (only village-ring rooms: market street) |
| Run 3: entered a changed forest room? | no |
| Read the heir's note at the inherited chest? | run 1 yes (founder's gauntlets note); run 2 no, run 3 no (didn't go back to the red chest) |
| Found and used the Ember spell (Cast) unprompted? | no. Saw "Cast: Q / V" in the pause menu controls, never had anything to cast |
| Grandfather's chest (old shrine) | not seen |
| The Old Stag | not reached |
| Walked the woodcutter shortcut home (gen 2+)? | no |

Why C failed for this driver: every exit out of the village had a rusher just inside that killed a fresh heir before the driver could react (6 of 7 deaths were in the first room off the village). Gen 7 got furthest: pot corridor, dash-gap, cracked-wall room, then back alley, which showed the bark "North stands the forest gate. The trees beyond are older than the kingdom." Died there with 28 coins on a rusher.

## Timeline

Times are wall clock from page load (telemetry `startedAt`). Screenshot index in brackets (the full frame set isn't in the repo; the six kept frames are under Screenshots below).

| Time | Tag | What happened | What they said |
|---|---|---|---|
| 00:00 | RUN | Page loaded, village, Gen 1 Aldric. Hearts, pouch, house icon HUD [s001] | "No title screen, straight in. Good." |
| 00:15 | | Esc: pause has Settings / Family / Map tabs, full rebind table [s002-s005] | "Rebinding on day one, nice. Gamepad hint text at the bottom even though I'm on keyboard." |
| 00:38 | | Talked to the purple elder (E) | |
| 00:57 | DS | Smashed a pot by the house, nothing in the way | |
| 01:16 | BANK | Pressed E at a small box by the door: "Banked 2. 2 in the bank." [s015] | "That's the bank? It had no label. I found it by accident." |
| 01:46 | INH | Opened the big red chest: Founder's gauntlets + founder's note [s019] | "Okay, a family heirloom chest. Rogue Legacy vibes." |
| 02:08 | | North exit to market street | |
| 02:15 | DEATH | Rusher, 3 hits, dead in ~6 s | "Didn't see that coming at all." (artifact: game ran while I read the screenshot) |
| 02:20 | RUN | Continue as Edmund. Bark: "Someone has left flowers on the doorstep for Aldric." | |
| 03:00 | CHG | Gen 2: north exit tell changed, walked straight to it, market street "opened-wall" | "The wall's open now - the world remembers." |
| 04:00 | DEATH | Same rusher, market street | |
| 04:10 | RUN | Gen 3 Maud, went east to pot corridor, smashed pots, picked 7 coins | |
| 05:10 | DEATH | Weak rusher in pot corridor, 5 coins carried and lost (2 spilled) | |
| 05:32 | RUN | Gen 4 Osric. Opened map with M [s045] | "Map with M works, rooms show icons when changed." |
| 06:20 | DEATH | Rusher in well yard | |
| 06:27 | RUN/CHG | Gen 5 Fenna went west on purpose: well yard flooded, "Water laps over the well's lip. The yard has become a pond." [s057] | "Oh, it's a pond now. Love it." |
| 07:14 | DEATH | Rusher, well yard | |
| 07:17 | RUN/CHG | Gen 6 Hild. Set Game speed to 25% (Assist) to compensate for lag [s062]. Well yard now overgrown: "This is where Fenna fell. The place feels quieter for it." [s063] | "It names my last heir's death spot. That's the hook." |
| 08:56 | DEATH | Rusher, well yard, 0 kills so far across 6 heirs | "My swings aren't connecting, or it has a lot of HP." |
| 09:01 | RUN | Gen 7 Bryn. West exit "Overgrown": hacked at it, couldn't pass, no feedback [s071-s074] | "What does Overgrown want from me? Attack does nothing." |
| 09:40 | CONF | Map: Well yard, Market street, Pot corridor all tagged; only east ("The floor gave way") passable | |
| 10:30 | | Pot corridor collapsed: chasm across the room. Rusher on the far side couldn't reach me [s079-s082] | |
| 11:10 | | Dashed across the chasm, first kill of the session [s083-s087] | "Finally. Dash over the gap is satisfying." |
| 12:00 | DS | Smashed barrels for coins, dashed a second gap | |
| 12:40 | JOY | Hacked down a cracked wall, chest behind it, pouch to 28 [s094-s096] | "Yes. That's the feeling." |
| 13:40 | | Back alley: "North stands the forest gate." Rusher hit me, coins spilled 28 to 24 [s098] | |
| 14:00 | DEATH | Died with 24 coins carried, all lost. | "Should have banked. Fair." |
| 14:04 | RUN | Gen 8 Jory. The death card seemed to be skipped: my Attack press went straight to the village [s099] | "Wait, did I just skip the card?" |
| 14:10 | DS/BANK | Smashed 5 village pots, banked 3 at the box. "Banked 3. 5 in the bank." [s101-s103] | |
| 15:00 | | F8, telemetry file downloaded | |

## Confusion points

| Time | Where | What they tried | How long until they got past it |
|---|---|---|---|
| 01:16 | Village bank box | Didn't know where to bank; pressed E at an unlabelled box and it banked | by accident, ~20 s |
| 09:01 | Village west exit "Overgrown" | Attacked it, dashed into it, pressed E. No feedback | never; gave up after ~40 s |
| 09:01 | Village north exit "Barricaded" | Same | never |
| 09:40 | Exit labels in general | "Barricaded", "Overgrown", "The floor gave way", "Cleared": which ones block, which are just tells? Only "The floor gave way" was passable | unresolved |
| 13:40 | Leaving cracked-wall room west | Expected to go back the way I came; landed in a new room (back alley) | instant, but disorienting |
| 14:04 | Death card, gen 7 to 8 | Pressed Attack, found myself as the next heir | unresolved |
| all | Combat vs rushers | 0 kills in 6 heirs; couldn't tell if swings landed | mostly an artifact (see notes) |

## Delight moments

| Time | What triggered it | Their reaction |
|---|---|---|
| 02:20 | "Someone has left flowers on the doorstep for Aldric." | "Cute, the village mourns." |
| 06:27 | Well yard flooded, bark about the pond | "Oh, it's a pond now." |
| 07:17 | "This is where Fenna fell. The place feels quieter for it." | "That's the hook, it remembers my dead." |
| 11:10 | Dash across the chasm, first kill | "Finally." |
| 12:40 | Smashing the cracked wall to reach a chest | "Yes. That's the feeling." |

## The three questions

1. What did you think changed after you died?
   > "The rooms around the village change state per generation: the market street wall opened, the well yard flooded and then overgrew, the pot corridor collapsed into a chasm and later read 'Cleared'. The village remembers the dead heir with flowers. I lost everything in my pouch except what I banked."
2. Why did you (or didn't you) start another run?
   > "Runs were 30 seconds long, so dying cost nothing and the next heir was one key away. And I wanted to see what the tell on the door meant. In Hades I'd go again for the build; here I went again to see the room."
3. What was the most fun thing you did?
   > "Dashing over the collapsed floor and smashing that cracked wall to get the chest. That run felt like a real roguelite. Everything before it was me dying to the first enemy through each door."
4. (M2) Tell me about where you went in your later runs, and why.
   > "I followed the changes: north when the wall opened, west when the yard flooded, east once the floor gave way because it was the only door that let me through. I never found the forest. The back alley said the forest gate was north, then a rusher killed me."
5. (M2) Was there anything you went back to see?
   > "The well yard, twice, because the map flagged it and the bark talked about my dead heir. I didn't go back to the red chest - nothing told me the next heir had a note waiting."

## Quotes

- 01:16 "That's the bank? It had no label."
- 07:17 "It names my last heir's death spot. That's the hook."
- 09:01 "What does Overgrown want from me?"
- 12:40 "Yes. That's the feeling."
- 14:04 "Wait, did I just skip the card?"

## Telemetry export

F8 downloaded `ana-telemetry-2026-11-02T21-38-17.json`; saved as [AI1-telemetry.json](AI1-telemetry.json).

| From telemetry | Value |
|---|---|
| Runs started | 8 (7 deaths, run 8 alive at export) |
| Run 1 length | 132 s game time (death at 134.8 s into run) |
| Death spot (room) | run 1 market-street (rusher); later: market-street, pot-corridor, well-yard x3, back-alley |
| Loot carried vs banked | 45 picked total; banked 5 (2 in gen 1, 3 in gen 8); lost 28 in gen 7 (5 spilled), 7 in gen 3 |
| Rooms visited in run 2 | village, market-street (opened-wall) |
| Continue pressed (`gate.continuePressed`) | yes |
| Death to Continue (`gate.deathToContinueMs`) | 4979 ms |
| Stopped at the prompt (`gate.endedWithoutContinue`) | no |
| Played into a room after Continue (`gate.secondRunEngaged`) | yes |
| Changed rooms entered | 3 of 14 offered, all after a tell (`runsThatLooked` 3 of `runsWithChanges` 7) |

Mismatches for the telemetry owner ([#9](https://github.com/adamsilverstein/a-new-adventure/issues/9)):
- `introMs` is 4.7 s for run 1, then 42-290 s for runs 2-7 (run 7: 290162). That can't be an intro length. Looks like it measures until some later event.
- `counts.attacks` is 0 for runs 4 and 5 and `counts.dashes` is 0 for runs 1-6, though Attack and Dash were pressed in those runs. Probably the driver's instant key taps falling between frames at ~7 fps (see notes), but worth a look.
- `dashSmashes` 0 all session; the driver never dashed into a breakable, so this is plausibly correct.

## Notes and interpretation

### Real findings (likely to affect human players)

1. **Banking is hard to discover.** The bank box by the house door has no label or prompt I noticed, and in later generations the village exit label "Barricaded" sits right on top of it ([screenshot 5](img/ai1-05-barricaded-label-over-bank-box.jpg)). I found banking by pressing E at random. A roguelite player looks for a clear "deposit" spot; losing 28 coins in gen 7 felt like my fault only because I'd stumbled onto the box in gen 1.
2. **Exit state labels don't say whether you can pass.** "Barricaded", "Overgrown", "The floor gave way", "Cleared" all look the same. Overgrown and Barricaded blocked me with no feedback when I attacked, dashed or pressed E. Only "The floor gave way" let me through. Either show a blocked icon, or give feedback when you bump a blocked exit ("Thorns block the way").
3. **Attack seems to confirm the death card / Continue.** Gen 7 to 8: I pressed Attack (J) after dying and was straight into the village as Jory. A button-masher in a losing fight will skip the generation card, the thing that sells the hook. Repro: die with the game unpaused, press J on the death card. Consider ignoring Attack there, or a short input lockout.
4. **Rushers right inside every village exit punish a fresh heir hard.** 6 of 7 deaths were in the first room off the village, often within seconds of entering, and I got 0 kills in 6 heirs. Much of this is the driver (see artifacts), but the pattern still stands: the first room through each door has an enemy that charges on entry, and three hits is a whole life. A human may do better; worth watching in the human sessions.
5. **The pause screen shows gamepad help to a keyboard player.** "D-pad up and down move... A selects, B goes back, Start resumes" at the bottom while using keyboard. Small, but it reads like the game didn't notice my input.
6. **Hit spills coins without a clear message.** Getting hit in gen 7 dropped the pouch 28 to 24 with coins on the floor ([screenshot 4](img/ai1-04-hit-coins-spilled-one-heart.jpg)). The pouch flashed, which helped, but nothing said "pick them up". Fine for genre veterans; maybe not for others.
7. **The forest isn't signposted from the village.** The only forest mention I saw was a bark in the back alley ("North stands the forest gate"), four rooms deep. M2 content (woodcutter camp, Ember, Old Stag) never came up in 8 generations.
8. **Telemetry `introMs` looks wrong for runs 2+** (42-290 s). See the export section.

### Things the change system did well

- The tells reached me: board and door tells, map icons per changed room, death-spot bark ("This is where Fenna fell"), flowers on the doorstep. I went to look 3 times on purpose.
- Rooms really transform (flooded, overgrown, collapsed into a chasm, wall opened, cleared). Strong hook for a roguelite player.

### Artifacts of how the AI drove the game (don't weigh these)

- **Frame rate and latency:** headless Chromium ran at ~7 fps, and the game kept running in real time while the AI read each screenshot. Most hits and several deaths happened between screenshots. Combat difficulty and "0 kills" are mostly this.
- **Dropped inputs:** the driver sent key taps (down and up within a few ms). At 7 fps many fell between frames, so dashes and attacks sometimes didn't happen (telemetry shows 0 dashes in runs 1-6). If input is polled per frame, very short taps could also drop on a slow real machine, but a human's 50-100 ms taps would mostly survive.
- **Assist game speed** was turned to 25% then 65% from gen 6 to make up for the lag. A human probably wouldn't.
- **No title screen read, no sound.** Audio was muted, so any audio cues (enemy wind-up, bank chime) were missed.
- **Wall-clock timestamps** include the AI's thinking time, so run lengths look longer than a human's would be.

## Screenshots

![Gen 5: the flooded well yard after the tell](img/ai1-01-flooded-well-yard-tell.jpg)

*Gen 5: the flooded well yard after the tell*

![The map tagging changed rooms](img/ai1-02-map-changed-rooms.jpg)

*The map tagging changed rooms*

![Gen 7: the cracked wall smashed open, chest behind it](img/ai1-03-cracked-wall-smashed.jpg)

*Gen 7: the cracked wall smashed open, chest behind it*

![Gen 7: a hit spills coins, one heart left (finding 6)](img/ai1-04-hit-coins-spilled-one-heart.jpg)

*Gen 7: a hit spills coins, one heart left (finding 6)*

![Gen 8: the "Barricaded" exit label sits on the bank box (finding 1)](img/ai1-05-barricaded-label-over-bank-box.jpg)

*Gen 8: the "Barricaded" exit label sits on the bank box (finding 1)*

![Gen 7: village exit labels that don't say whether you can pass (finding 2)](img/ai1-06-village-exit-labels-gen7.jpg)

*Gen 7: village exit labels that don't say whether you can pass (finding 2)*

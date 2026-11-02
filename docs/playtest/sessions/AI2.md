# Observation sheet - AI2

> **Honesty note.** This session was played by an AI (Claude), not a person. It drove a headless Chromium (muted) through a Playwright script, looking at one screenshot at a time and sending batches of key presses. There's no reaction-time realism: the game ran in real time between commands, so many seconds passed between "seeing" and "acting" unless the game was paused. From generation 3 on, the AI turned Settings > Assist > Game speed down to 40% to make up for that, and it paused (Esc) between nearly every action. It played blind (no src/, planning/, docs/, tests read before or during play), in the persona of a careful, story-minded player who has played Rogue Legacy and some Zelda-likes. Treat this as a structured walkthrough by a stand-in, not as evidence about strangers.

Timestamps are wall clock from page load, pauses included (the telemetry shows about 15 min active and 26 min paused). The screenshot index (`#NNN`) points into the session's full frame set, which isn't in the repo; the six kept frames are under Screenshots below.

## Session

| | |
|---|---|
| Session | AI2 (AI stand-in, does not score) |
| Date | 2026-11-02 |
| Build (commit or itch.io version) | release build of `fc7ac3d` (scratchpad/playtest-build), served with `vite preview` |
| Input | keyboard (WASD, J, Space, E, Esc, Q tried) plus mouse in the pause menu |
| Browser and OS | Headless Chromium (Playwright), macOS, 1280x720, `--mute-audio` |
| Recorded | no (screenshots only, 243 frames) |
| Plays roguelites (which ones, in their words) | "Rogue Legacy, and the odd Zelda-like" (persona) |
| Knows Adam? | n/a - AI player |
| Stopped at | 41:16 because: chose to (5 generations done, 84 coins banked) |
| Hints given | none |
| Director minutes (prep + call + notes) | n/a |

## Gate check

### A. Dash-smash unprompted

| | |
|---|---|
| Happened? | yes, weakly: smashing yes, dashing for fun no |
| First time | ~01:05 to 02:09 (telemetry `firstDashSmash` at 65 s into run 1) |
| What it looked like | Walked past Old Maren, tried Space (a dash), then found J by trying keys and smashed the two pots by the oak. Nothing was blocking. Then went on to smash pots around the house and the well yard. Motive was coins and curiosity, not the feel of it |
| Was anything requiring it? (enemy present, blocked path, a hint) | No. Later the pot wall in the pot corridor and the cracked wall in the old storehouse did require it |
| How many separate times | Many (every room with pots or crates). Dash only ever got used to cross the chasm or get out of an enemy's red ring |

### B. Run 2

| | |
|---|---|
| Died (first death) at | ~04:30 (well yard, during the AI's think time, so it didn't see the death screen) |
| What they said about changes after death (live, before the questions) | "The village remembers. Maren knows Aldric fell, and there's water under the well-yard door." Saw the "Water under the door" tell and the caption "Someone has left flowers on the doorstep for Aldric" right away |
| Pressed "Continue as <heir>"? | yes, every time (gen 2, 3, 4, 5). The first one was likely a stray attack (J) press that caught the Continue button (see bugs) |
| Time from death to Continue | 9.4 s for the first (`gate.deathToContinueMs` 9439). Later ones were slower because the AI paused over the card |
| What they did at the prompt (read the card, waited, pressed at once) | Read the card text each time (gen 3, 4, 5), then pressed Enter |
| Did they go and look at a changed room? | yes, in every run |
| Which room, and how did they get there | Gen 2: the Map showed a coin pouch on the well yard and Maren said "Aldric's coins still lie in the well yard". Went straight there through the "Water under the door" tell; found it flooded. Gen 3: went back to the well yard for both cairns. Gen 4: Family said Osric "changed the market street: a wall came down", so went straight to the market street. Gen 5: Map said "Fenna's relic, 25 coins" on the bramble path, so went back through the forest for it |
| Did they say it was changed, in their words? | "The yard is a pond now. Barrels are floating." "The shop front fell in and there's a chest behind it, so Osric's death opened a path." |

### C. M2: the forest across generations

| | |
|---|---|
| Route at the woodcutter camp (run 1 / 2 / 3) | Never found a woodcutter camp. Reached Forest edge and the Bramble path only |
| Run 2: entered a changed forest room? | Gen 4 (first forest visit): entered the bramble path, which had been "scorched" since Aldric. The "Scorched" tell was on screen first. Gen 5: went back to the bramble path (tell: "Overgrown"); brambles had grown back |
| Run 3: entered a changed forest room? | see above. Never found the "stag approach" or the "hunter's blind" that the Family tab says changed |
| Read the heir's note at the inherited chest? | Read the founder's gauntlets note in gen 1 (red chest by the house). Never went back to that chest in later runs, so it's unknown whether it held an heir's note. Missed opportunity |
| Found and used the Ember spell (Cast) unprompted? | No. Found "Cast: Q / V / middle click" only by scrolling to the bottom of Settings at ~16:00. Pressing Q in the village did nothing visible |
| Grandfather's chest (old shrine) | not found |
| The Old Stag | not reached |
| Walked the woodcutter shortcut home (gen 2+)? | no (not found) |

## Timeline

| Time | Tag | What happened | What they said |
|---|---|---|---|
| 00:00 | RUN | Page loaded straight into "Generation 1 / Aldric / Once upon a time, Aldric set out to find the founder's treasure." No title screen, no controls on screen | "No controls shown. Let me try Esc." |
| 00:20 | CONF | Pause menu (Settings / Family / Map). The footer lists only gamepad controls. Keyboard controls are at the very bottom of Settings, which I didn't find until 16:00 | "How do I attack?" |
| 00:40 | | WASD moves. E prompt over Old Maren: "Mind the forest gate. The old tales say the seal lies somewhere past it." | |
| 01:05 | DS | Space = some dash; J found by trying keys. Smashed pots by the oak for coins | "Coins fly to me. Nice." |
| 01:40 | | Pip: "Are you really going to find the treasure? Can I hold it after?" | |
| 03:19 | INH, JOY | Red chest: "Founder's gauntlets - These gauntlets sealed the treasure. Smash whatever stands in your way, and bring the coins home. - the founder" | "A note from the founder. I like this." |
| 03:41 | BANK, CONF | E at the box with the round sign moved 6 coins to the house counter. No message, just the HUD swap | "Did that bank? I think so?" |
| 04:00 | | West exit, well yard. Smashed a pot. A dark rock with a blue outline turned out to be an enemy | |
| ~04:30 | DEATH | Died off screen while the AI was thinking (no pause). Next frame was already Gen 2 Jory | (artifact) |
| 05:15 | CHG, JOY | Family tab: Aldric "Fell in the well yard; 6 banked; 2 left where they fell; changed the well yard: water under the door; changed the bramble path: scorched; found the founder's gauntlets". Map shows a pouch on the well yard | "How did Aldric scorch a bramble path he never walked?" |
| 06:00 | CHG, JOY | Maren now: "Aldric's coins still lie in the well yard. Go and bring them home." / "We rang the bell for them at dusk." / "Since Aldric fell in the well yard, the bramble path has not been the same." | "The village remembers him." |
| 06:32 | BUG | Two overlapping "Water under the door" labels at the west exit. The heir model tips over sideways in the exit ring | |
| 07:00 | CHG, JOY | Well yard flooded: "Water laps over the well's lip. The yard has become a pond." Cairn: "Aldric fell here / 2 coins" | "Oh, that's the change." |
| 07:35 | DEATH | Slime hits cost a heart and a coin each. Died to it within a second of real time | (latency artifact) |
| 07:54 | | Card: "Twice now the well yard has taken one of the family. Osric walks in carefully. The stag approach and one other place have changed." Waited for "Continue as Osric" | "'One other place' - now I want to find it." |
| 08:31 | | Set Game speed 40% (Assist) | (artifact workaround) |
| 08:45 | CHG | Map: "Changed in generation 3: The flood drained to a pond and the yard grew wild. Aldric's relic, 2 coins. Jory's relic, 2 coins." | "'Relic' for a coin pouch?" |
| 09:33 | CHG, JOY | Well yard gen 3: pond shrank, bushes grew. Two cairns in light beams. "This is where Jory fell. The place feels quieter for it." Picked up both (4 coins). The cairns vanish once looted | "A bit sad they disappear completely." |
| 11:01 | | South to the Cellar. A caster fires slow orange orbs | |
| 12:00 | CONF | With 1 heart, tried to leave by the white ring at the cellar door. Standing in it, pushing, E and J all did nothing. A dash a step to the left took me through | "Why can't I leave? Is the room locked?" |
| 14:07 | BANK | Back home, banked 8 (house 14), "+8 banked" floats up. Hearts did not refill at home | "How do I heal?" |
| 14:40 | JOY | Maren: "I bounced Aldric on my knee, then Jory. Now here you are, Osric." / "Aldric sat under this oak as a child. You have the very same frown." | "Maren is the heart of this." |
| 16:04 | CONF | Found Controls at the bottom of Settings: Dash, Attack, Interact, Pause, Cast | "There's a Cast?" |
| 17:03 | DEATH | Market street on 1 heart: closed on a still slime and died | |
| 17:46 | CONF | Gen 4 card: "First Jory, then Osric in the market street. Now the tale is Fenna's to carry. The hunter's blind and one other place have changed." | "Jory died in the well yard, not the market street, and where's Aldric?" |
| 18:00 | BUG | Family: Aldric's card still says "2 coins left where they fell" after Osric picked them up. Jory's card never listed coins left | |
| 18:37 | CHG, JOY | Market street: the wall is down. "The shop front has fallen in. Something waits in the back room." Chest behind it | "Osric's death opened a path!" |
| 19:37 | JOY | First kill: dashed out of the slime's red ring, then two swings during its recovery | "Got the rhythm." |
| 22:36 | JOY | Widow Rowena: "3 lamps burn in my window now." / "I lit a lamp in the window for Osric. I'll light one for you too, Fenna." | "Ominous. I love it." |
| 23:00 | CONF | The gate room's white ring with a label next to it isn't the exit. The exit is a gap a step away | |
| 23:49 | BANK, BUG | Banked 22 (house 36). A stray "A wall came down" label floats by the bank box, nowhere near an exit | |
| 25:07 | DS | Pot corridor: smashed through a wall of pots, killed a blob | |
| 25:48 | JOY | Chasm: guessed that the dash crosses it, and it did | "Zelda moment." |
| 26:36 | JOY | Old storehouse: cracked wall, smashed it in ~5 hits ("Smash whatever stands in your way") | "That's what the gauntlets are for." |
| 27:12 | CONF | The chest behind the smashed wall shows no E prompt and won't open from any side | "I earned that and it won't open?" |
| 28:00 | JOY | West door loops back to Rowena's gate room | "The world connects." |
| 28:24 | | Forest gate: "The branches close overhead. Somewhere ahead, the seal is waiting." | |
| 30:02 | CONF | Killed a forest slime. A boarded-up door (X planks) at the north of the clearing: no prompt, swings do nothing | "Locked? Later?" |
| 31:17 | CHG | Bramble path (tell: "Scorched"): burnt trees, ash, hedges, a chest in a light beam | "This is what Aldric scorched." |
| 31:59 | | The beam chest was coins (no story text). A slime hopped the hedge while I was opening it | |
| 32:44 | DEATH, CONF | Fled west with 25 coins on 1 heart. At the exit the model lay sideways against the edge and the exit didn't fire. Died there. "25 left where they fell" | "I was AT the exit." |
| 33:12 | | Card: "Fenna fell under the old trees of the bramble path. The forest will remember. The market street and 2 other places have changed." Hearts back to 3 | |
| 34:00 | CHG | Map: market street "shopkeeper barricaded the broken shop front with crates"; pot corridor "Floor collapsed across the middle"; bramble path "brambles grew back... Fenna's relic, 25 coins" | "Going back for Fenna's coins." |
| 35:44 | CONF, JOY | Realised the white ring + diamond is where you ARRIVE, and the label beside it names the change in the room it leads to | "I've been walking into spawn pads all game." |
| 37:54 | CHG, JOY | Bramble path gen 5: green again, brambles in lanes. "This is where Fenna fell. The place feels quieter for it." Recovered 25, opened the beam chest (48 carried) | "Same line as Jory's, though." |
| 40:43 | BANK | Walked home, banked 48 (house 84) | |
| 41:00 | | A purple-robed figure in the square has no E prompt | |
| 41:16 | | F8 telemetry export. Stopped | |

## Confusion points

| Time | Where | What they tried | How long until they got past it |
|---|---|---|---|
| 00:20 | Start | Looked for controls; the pause footer is gamepad only | ~1 min of trying keys (J found by trial). Full list only at 16:00, at the bottom of Settings |
| 03:41 | Bank box | Pressed E. Coins moved with no message | Understood from the HUD counter; the "+N banked" float only showed later |
| 05:15 | Family tab | Aldric "changed the bramble path: scorched" though he never went there | Never resolved; it read as a cause with no visible link |
| 12:00 | Cellar door | Stood in the white ring, pushed into it, pressed E and J | ~2 min; a dash a step to the left worked |
| 14:07 | Village | Looked for a way to heal on 1 heart | Never; hearts refilled only with a new heir |
| 17:46 | Gen 4 card | "First Jory, then Osric in the market street" | Unresolved; reads as if both died in the market street, and Aldric is dropped |
| 23:00, 32:44 | Gate room, bramble path | Treated the white ring as the door | Got it at 35:44. Cost Fenna's life at 32:44 |
| 27:12 | Old storehouse | Chest behind the smashed wall: E, J, from front and side | Gave up after ~1 min |
| 30:02 | Forest edge | Boarded door: walked into it, E, J | Gave up |
| 16:10 | Village | Q (Cast) did nothing visible | Gave up |

## Delight moments

| Time | What triggered it | Their reaction |
|---|---|---|
| 03:19 | The founder's note in the gauntlets chest | Felt like a real inheritance |
| 06:00 | Maren's lines change after a death | "The village remembers him" |
| 07:00 | The flooded well yard and the "Aldric fell here" cairn | The clearest change in the game |
| 14:40 | "I bounced Aldric on my knee, then Jory. Now here you are, Osric." | The best line in the session |
| 18:37 | The market street wall down, chest revealed | "His death opened a path" |
| 22:36 | Rowena's lamps, one per death | Ominous and warm at once |
| 25:48 / 26:36 | Dash across the chasm, smashing the cracked wall | Zelda-style "aha" |
| 37:54 | Going back for Fenna's 25 coins and getting them home | Recovering a lost heir's pouch felt like closing a loop |

## The three questions

Answered in the persona's voice.

1. What did you think changed after you died?
   > Places changed because of where we died. Aldric fell in the well yard and it flooded. Next time it drained to a pond and went wild, and there were little cairns with our coins where each of us fell. Osric died in the market street and the shop front caved in, which opened up a chest, and next generation the shopkeeper had boarded it up with crates. The bramble path went from scorched to grown over. People changed too: Maren talks about everyone she's buried, and Rowena lights a lamp for each of us. What I couldn't work out is why a death in one place changes somewhere else. Aldric "scorched the bramble path" without ever going near it.

2. Why did you (or didn't you) start another run?
   > Partly because there was nothing else to press. The card says "Continue as..." and I wanted to. But mostly to get the coins back and see what the card meant by "one other place has changed". That line is a hook: it tells you something's different without telling you where, so you go and look.

3. What was the most fun thing you did?
   > Going back into the flooded well yard and finding Aldric's cairn. And reading Maren every time. In the play itself, smashing the cracked wall in the storehouse once it clicked that the gauntlets were for exactly that, and dashing over the chasm.

4. (M2) Tell me about where you went in your later runs, and why.
   > Each heir went wherever the last one left something: Jory to the well yard for Aldric's coins, Osric back there for both cairns, Fenna up to the market street because the Family tab said the wall came down, then through the forest gate because Maren and Rowena kept talking about it. Hild went straight back to the bramble path for Fenna's 25 coins and carried them home. I used the Map more than anything; the pouch icons and "Changed in generation N" lines told me where to go.

5. (M2) Was there anything you went back to see?
   > The well yard, twice. The bramble path, to get Fenna's coins and see the brambles grown back. I never found the stag approach or the hunter's blind, even though the family history says they changed. I'd have gone looking if I knew where they were, but the map doesn't show them yet.

## Quotes

- 05:15 "How did Aldric scorch a bramble path he never walked?"
- 07:54 "'One other place' - now I want to find it."
- 14:40 "Maren is the heart of this."
- 18:37 "Osric's death opened a path!"
- 27:12 "I earned that and it won't open?"
- 32:44 "I was AT the exit."
- 35:44 "I've been walking into spawn pads all game."

## Telemetry export

Exported with F8 at 41:16. The download worked, and the file is saved as [AI2-telemetry.json](AI2-telemetry.json).

| From telemetry | Value |
|---|---|
| Runs started | 5 (`runCount` 5) |
| Run 1 length | 4.35 min (`first-run-length`) |
| Death spot (room) | Well yard (gen 1, gen 2), market street (gen 3), bramble path (gen 4) |
| Loot carried vs banked | 84 banked in all, 29 lost to relics (`relic-to-bank` 0.35) |
| Rooms visited in run 2 | `secondRunRoomsEntered` 1 (well yard; died there) |
| Continue pressed (`gate.continuePressed`) | yes |
| Death to Continue (`gate.deathToContinueMs`) | 9439 ms |
| Stopped at the prompt (`gate.endedWithoutContinue`) | no |
| Played into a room after Continue (`gate.secondRunEngaged`, supporting only) | yes |
| Changed rooms entered | 5 of 9 offered, all after a tell (`changedRoomsEnteredAfterTell` 5). `runsThatLooked` 4 of `runsWithChanges` 4. `prizesOpenedInChangedRooms` 1 |

Other targets in the file: median run length 3.03 min (target 10-15, not met; mostly an artifact of AI latency deaths), bank rate 75% (target 40-70%, not met), guardian not reached. Active 15.2 min, paused 26.1 min.

## Notes and interpretation

### Real findings (bugs, unclear UI, exits, story clarity, crashes)

1. **Exits are hard to read. Highest impact.** The white ring with a diamond (the arrival pad) sits right next to each doorway and carries the tell label, so it reads as "the door". Stepping into it does nothing, and the real trigger is in the gap beside it. This cost one heir (Fenna died at the bramble-path exit, 32:44) and ~2 min stuck in the cellar (12:00). In several exits the trigger also didn't fire when entered from slightly the wrong angle; the heir pushed against the edge instead. Suggest making the doorway itself the obvious target (floor arrow, glow) and moving the arrival pad and the label off the door line.
2. **Tell labels duplicate and stray.** Two overlapping "Water under the door" labels at the well-yard exit (06:32), the same for "Overgrown" (09:33). "A wall came down", then "Barricaded" / "The floor gave way" / "Overgrown" float in the middle of the village square near the bank box and the signpost, far from any door (23:49, 33:12, 40:43). In gen 5 there are four labels in the square at once and it's hard to tell which door each belongs to.
3. **The heir model tips over sideways** when pressed against a wall or an exit edge (06:32, 09:33, 14:07, 32:44). It looks like a fall or death pose. Possibly linked to the exit not firing.
4. **No keyboard controls on screen.** The pause footer lists only gamepad controls. Keyboard bindings are at the very bottom of Settings. Attack was found by trial; Cast (Q) was never discovered in play and did nothing in the village. A first-run prompt ("J / click to attack, Space to dash, E to interact") would help.
5. **Story clarity on the generation card.** Gen 4 card: "First Jory, then Osric in the market street." It reads as if both died in the market street, and Aldric (the first death) is left out. Rowena's line "Jory, then Osric, and now Fenna" also drops Aldric. If it's deliberate (only the last two), it reads as a slip.
6. **Cross-room changes have no visible cause.** Each death also changes a room the heir never visited (Aldric "changed the bramble path: scorched"; Jory "changed the stag approach: a tree came down"; Osric "changed the hunter's blind"). The same-room changes are beautifully legible. The remote ones feel random, and two of them (stag approach, hunter's blind) are in rooms the map never showed, so they can't be followed up.
7. **Stale Family-tab data.** Aldric's card still says "2 coins left where they fell" after Osric picked them up (17:46 on). Jory's card never lists "2 coins left where they fell", but the map said "Jory's relic, 2 coins".
8. **Unopenable chest after the payoff.** The chest behind the smashed cracked wall in the old storehouse (27:12) shows no prompt and won't open. After the best "aha" of the session that felt like a broken promise. Same for the boarded door in the forest edge: no feedback on whether it's a later unlock.
9. **Combat is very punishing on 1 heart, with no way to heal.** Hearts don't refill on returning home; they only reset with a new heir. Each hit also knocks out a coin. Not knowing this sent two heirs out on 1 heart.
10. **Small things.** Banking has no confirmation the first time (03:41); later a "+N banked" float appears, which is good. The "relic" wording for a coin pouch on the map is odd. "This is where X fell. The place feels quieter for it." repeats word for word. The purple-robed figure in the square looks like an NPC but can't be talked to. No crashes or console errors (only GL ReadPixels perf warnings).
11. **Possible: Continue can be triggered by mashing attack.** The first "Continue as Jory" was pressed ~9 s after the death while the AI was sending J (attack) presses and never saw the card. If the Continue button accepts the attack key, a player mashing attack at death skips the card. Repro: die while holding or mashing J, and watch whether the card is skipped. Unconfirmed; it could also be timing.

What worked, for the record: the well yard flood, the cairns with "X fell here / N coins", Maren's and Rowena's changing lines, the Family and Map tabs (the Map's "Changed in generation N" lines and pouch icons drove every route choice), the market street wall coming down to reveal a chest, the slime's red-ring telegraph, and dash-to-cross the chasm. A was a weak yes (pots smashed off-path for coins); B was a clear yes in every run.

### Artifacts of how the game was driven (not findings)

- The first two deaths (gen 1 well yard, gen 2 well yard) came mostly from latency: the game kept running for seconds between screenshot and action. Run lengths (median 3 min) are short for that reason, and gen 1's death screen was never seen.
- Game speed was set to 40% from gen 3 on, and nearly every action was paused around. Combat difficulty judgments are unreliable.
- Movement was in timed key holds, so overshooting doors and bumping into walls (and so some exit misses) were partly the driver's fault. The arrival-pad confusion is real, though: it's visible in still screenshots.
- No audio, so any sound cues for banking, hits or tells were missed.
- Exploration was thorough but slow; a human would probably have found the stag approach and the hunter's blind in the same time.

## Screenshots

![Gen 2: the flooded well yard](img/ai2-01-flooded-well-yard-gen2.jpg)

*Gen 2: the flooded well yard*

![Gen 2: the Family tab, with Aldric's remote "scorched" change (finding 6)](img/ai2-02-family-tab-gen2.jpg)

*Gen 2: the Family tab, with Aldric's remote "scorched" change (finding 6)*

![Gen 4: the market street wall down, chest revealed](img/ai2-03-market-street-wall-down-gen4.jpg)

*Gen 4: the market street wall down, chest revealed*

![Gen 5: the generation card](img/ai2-04-generation-card-gen5.jpg)

*Gen 5: the generation card*

![Tell labels stacked in the village square, away from their doors (finding 2)](img/ai2-05-stray-tell-labels-village.jpg)

*Tell labels stacked in the village square, away from their doors (finding 2)*

![Cellar: the arrival ring and label read as the door (finding 1)](img/ai2-06-cellar-exit-ring-not-door.jpg)

*Cellar: the arrival ring and label read as the door (finding 1)*

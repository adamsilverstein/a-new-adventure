# M2 gate scoring (#34): AI proxy

Scored from [gate-scoring.md](../gate-scoring.md), with three AI players (AI1-AI3) in place of the three strangers (S1-S3). Sources: the observation sheets [AI1.md](AI1.md), [AI2.md](AI2.md) and [AI3.md](AI3.md), and their telemetry exports ([AI1](AI1-telemetry.json), [AI2](AI2-telemetry.json), [AI3](AI3-telemetry.json)). Where a sheet and its telemetry disagree, both are noted.

**Result:** AI proxy go, on the rule. A 2 of 3. B 2 of 3 on the #34 rule (runs 2 and 3 both), with AI3's 12 s run 3 scored like "stopped before run 3"; counted as a no instead, B would be 1 of 3, a pivot with weak half B. C was barely reached. O8 stays open until humans play.

## Read this first: a proxy, not a stranger test

AI players aren't valid strangers under D24, which asks for roguelite players who don't know the designer. Adam had no human testers available, so Adam asked for AI testing in their place. This is a proxy result:

- **What it can show:** bugs, unclear UI, exits that don't read, story text that doesn't add up, and whether the change system's tells reach a player who is looking for them.
- **What it can't show:** whether the game is fun, or whether a person feels the pull to see what changed. Each AI played a persona and wrote the quotes in that persona's voice. Nobody laughed, got bored or felt anything.
- **What it distorts:** combat and timing. The players drove headless Chromium through Playwright, one screenshot at a time. AI1 ran at about 7 fps with the game unpaused while it thought; AI2 and AI3 paused between most actions and turned Assist game speed down (AI1 to 25-65%, AI2 to 40%, AI3 to 50%). Early deaths, run lengths and kill counts are mostly artifacts. There was no audio.

O8 (stranger-test the hook and record their words) stays open. A human stranger test runs when testers are available.

## Worksheet

| | AI1 | AI2 | AI3 |
|---|---|---|---|
| Persona | Seasoned roguelite player (Hades, Rogue Legacy, Dead Cells), keyboard only | Careful, story-minded player (Rogue Legacy, Zelda-likes), keyboard plus mouse in menus | Casual player, "not very good" at action games, keyboard plus mouse aim |
| Valid stranger (roguelite player, doesn't know Adam, no hint about A or B) | No: AI (proxy) | No: AI (proxy) | No: AI (proxy) |
| A. Dash-smash unprompted (yes / no) | yes | yes (weak) | no |
| A. First time (mm:ss) and what | 00:57: smashed a village pot by the house that wasn't in the way. Gen 8: walked a line through the village smashing every pot, then banked. `dashSmashed` false (no dash into anything) | 01:05: found J by trying keys and smashed the pots by the oak, nothing blocking. Telemetry `firstDashSmash` at 65 s with 2 `dashSmashes` in run 1, though the sheet says the dash was never used for fun | Smashing was sword swings on the path and a cracked wall with a chest behind it (a lure, not play). Dash only crossed chasms and dodged telegraphs. Telemetry `dashSmashes` 0 in every run. Borderline: run 1 smashed 3 village pots while learning the keys |
| B1. Pressed "Continue as <heir>" (yes / no) | yes (all 7 deaths) | yes (all 4) | yes (all 3) |
| Death to Continue (s, `gate.deathToContinueMs`) | 5.0 | 9.4 (likely a stray J press, see findings) | 17.0 |
| B2. Went to look at a changed room, or named a change (yes / no) | yes | yes | yes (weak) |
| B2. Evidence (time, room, quote) | 03:00, gen 2: saw the north door tell, walked straight to the market street (opened wall). "The wall's open now - the world remembers." | 05:15-07:00, gen 2: Map and Maren pointed to the well yard; went in through the "Water under the door" tell. "The yard is a pond now. Barrels are floating." | 02:30, gen 2: went back north to the market street (opened wall) for the death spot and its coins, 13 s in, tell seen. Didn't remark on the wall live; named the barricaded gate and the pond in question 1, adding "I didn't really plan around it, I just bumped into it." |
| B, run 2 | yes | yes | yes |
| B, run 3 (#34 rule) | no: went east to the unchanged pot corridor and skipped the changed market street, where two heirs had died. Looked again in runs 5 and 6 | yes: back to the well yard (overgrown) for both cairns, tell seen | not scored: died in the unchanged well yard 12 s in (0.24 active min), a driving artifact, so scored like "stopped before run 3". Looked again in run 4 |
| **B. Runs 2 and 3 to see what changed (#34 rule)** | **no** | **yes** | **yes** (run 3 scored as stopped) |
| `runsThatLooked` / `runsWithChanges` | 3 / 7 | 4 / 4 | 2 / 3 |
| `changedRoomsEnteredAfterTell` / offered | 3 / 14 | 5 / 9 | 3 / 6 |

| Half | Count (of 3) | Passes (2+)? |
|---|---|---|
| A. Dash-smash | 2 (AI1, AI2) | yes |
| B. Run 2 for the change, across runs 2 and 3 (#34 rule) | 2 (AI2, AI3) | yes |
| B if AI3's 12 s run 3 counts as a no | 1 (AI2) | no |

**Outcome:** go, on the rule, as an AI proxy only. Both halves pass: A 2 of 3, B 2 of 3 on the #34 rule. The route matters: AI3's run 3 lasted 12 s (0.24 active min), and this sheet treats early deaths as driving artifacts, so it's scored like the "stopped before run 3" clause. Counted as a no, B would be 1 of 3: a pivot with weak half B. Run-to-run pull is the thing the human test has to check.

**One-line evidence for the decision:** "A 2/3 (AI1 and AI2 smashed pots off the path; AI3 only smashed what was in the way), B 2/3 on the #34 rule (all three walked into a changed room after its tell in run 2; AI2 did again in run 3, AI1 didn't, AI3's 12 s run 3 is scored as stopped); all three are AI personas, so this proves readability, not fun."

Designer run (doesn't count; for the record): Adam played the M2 build directly. In Adam's words, it's "pretty fun", with "lots to improve but going in the right direction", and "its hard to find the room exits, especially the south (down) direction". That led to the in-world exit markers in [#192](https://github.com/adamsilverstein/a-new-adventure/issues/192) and [#196](https://github.com/adamsilverstein/a-new-adventure/pull/196). A and B weren't scored from it, since no sheet was kept.

## C. M2: the forest across generations

Mostly not reached, because most early heirs died in the first room off the village.

| | AI1 | AI2 | AI3 |
|---|---|---|---|
| Reached the forest | no (back alley in gen 7, then died) | gen 4 and 5: forest edge and bramble path | gen 4 only: woodcutter camp to the guardian glade |
| Route at the woodcutter camp | never reached | never reached | route A (fallen oak), then swarm hive, mushroom ring, thorn maze |
| Entered a changed forest room | no | yes: bramble path scorched (gen 4) and overgrown (gen 5), tell first both times | yes: ember hollow (collapsed) and guardian glade (overgrown), gen 4, tell first |
| Heir's note at the inherited chest | founder's note only (gen 1) | founder's note only (gen 1); never went back | Aldric's letter in gen 2; not in gens 3 or 4 |
| Ember spell (Cast) | never found; saw "Cast" in the controls list | never found; Q in the village did nothing | never found |
| Grandfather's chest (old shrine) | not seen | not found | not noticed; a mushroom-ring shrine gave a Lodestone |
| The Old Stag | not reached | not reached | spared, deliberately ("I'm not killing a deer"); `sealBroken` true |
| Woodcutter shortcut home | no | no | no |

Nobody found Ember. Only AI3 reached the stag and the seal, in its fourth generation at 50% game speed with Assist damage at 25%.

## Findings

Merged across the three players and ranked by how much they'd hurt a real stranger. "Seen by" lists the players whose sheets or telemetry show it. None of these has been reproduced by hand yet.

| # | Severity | Finding | Seen by | Evidence |
|---|---|---|---|---|
| 1 | High | **Exits don't read as exits, and some don't fire.** The white arrival ring and its tell label sit beside each doorway and read as "the door"; stepping in does nothing and the trigger is in the gap beside it. Some exits don't fire from a slightly wrong angle, and the heir tips over sideways against the edge. One room's south exit sits half off screen. Cost AI2 an heir at 32:44 and about 2 min in the cellar; AI3 took 4 tries at the flooded west exit | AI2, AI3 | [ai2-06](img/ai2-06-cellar-exit-ring-not-door.jpg), [ai3-01](img/ai3-01-south-exit-stuck.jpg) |
| 2 | High | **Attack aims at the mouse cursor, and nothing says so.** A keyboard player with the mouse parked swings at empty air. AI3: 15 attacks, 0 kills, 3 deaths in gens 1-3, then 18 kills in gen 4 once it aimed with the mouse. AI1, keyboard only, had 0 kills in 6 heirs ("my swings aren't connecting"), which may be the same cause | AI3 (AI1 likely) | [ai3-02](img/ai3-02-attack-follows-mouse.jpg) |
| 3 | High | **Early runs are short and harsh (O12).** A rusher waits just inside most exits off the village; 3 hearts, a heart per hit, no healing at home, and every hit spills coins. Median run length 1.08, 3.03 and 1.04 min against a 10-15 min target; first run 2.3, 4.4 and 1.7 min against 4+ (AI2's 4.35 min first run met it). 6 of AI1's 7 deaths were in the first room off the village. Much of this is the driving, but the shape is worth tuning | AI1, AI2, AI3 | [ai1-04](img/ai1-04-hit-coins-spilled-one-heart.jpg) |
| 4 | High | **Attack on the death card skips the generation card.** AI1 pressed J after dying and was in the village as the next heir, card unseen. AI2's first Continue came while it was sending J presses. A player mashing attack in a losing fight skips the moment that sells the hook | AI1 (seen), AI2 (suspected) | - |
| 5 | Medium | **Controls are never taught.** No controls on screen at the start. The pause footer lists only gamepad buttons to a keyboard player. The keyboard list is at the very bottom of Settings. Attack was found by trial, Cast never in play, mouse aim (finding 2) not at all. Left and Right don't switch pause tabs. The bank box has no label, so all three found banking by pressing E at random, and AI2's first bank showed no message | AI1, AI2, AI3 | - |
| 6 | Medium | **Tell labels stack and stray.** Two identical labels overlap at one exit ("Water under the door", "Overgrown"). Labels float in the village square far from their doors, four at once by gen 5. "Barricaded" sits on the bank box. In the chapel a label sat on top of the heir | AI1, AI2, AI3 | [ai1-05](img/ai1-05-barricaded-label-over-bank-box.jpg), [ai2-05](img/ai2-05-stray-tell-labels-village.jpg) |
| 7 | Medium | **Blocked exits give no feedback.** "Barricaded", "Overgrown", "The floor gave way" and "Cleared" look the same, and nothing says which can be passed. Attacking, dashing or pressing E at a blocked one does nothing. The boarded door at the forest edge is the same | AI1, AI2 | [ai1-06](img/ai1-06-village-exit-labels-gen7.jpg) |
| 8 | Medium | **Chests that can't be opened or reached.** The chest behind the smashed cracked wall in the old storehouse shows no prompt and won't open (AI2: "I earned that and it won't open?"). In ember hollow, one chest is boxed in by trees and another sits on a caster's ledge with no way up. The thorn-maze chest's E prompt shows from one side only | AI2, AI3 | - |
| 9 | Medium | **No ending beat after the seal.** After the seal cutscene, play resumes next to the cracked seal with no "what now". Sparing the stag shows no confirmation until you come back to the room | AI3 | [ai3-06](img/ai3-06-seal-history.jpg) |
| 10 | Low | **Family story text slips.** Gen 4 card: "First Jory, then Osric in the market street" reads as if both died there (Jory died in the well yard) and drops Aldric; Rowena's line drops Aldric too. Aldric's Family card still says "2 coins left where they fell" after they were picked up; Jory's never lists his. "This is where X fell. The place feels quieter for it." repeats word for word. "Relic" reads oddly for a coin pouch | AI2 | [ai2-04](img/ai2-04-generation-card-gen5.jpg) (the gen 5 card, for the card's form; the gen 4 text isn't in a kept screenshot) |
| 11 | Low | **Changes in rooms the player can't link or find.** Each death also changes a room the heir never visited ("Aldric changed the bramble path: scorched"), and two of those rooms never appear on the map, so the card's "and one other place" can't be followed up. AI3 didn't know where "the ember hollow" was | AI2, AI3 | [ai2-02](img/ai2-02-family-tab-gen2.jpg) |
| 12 | Low | **Wayfinding.** The forest isn't signposted from the village (first mention is a bark four rooms in). Similar village rooms get mixed up until the map is opened | AI1, AI3 | [ai1-02](img/ai1-02-map-changed-rooms.jpg) |
| 13 | Low | **Input dropped just after unpausing.** Keys pressed in the first ~200 ms after Esc-resume are ignored. Telemetry shows 0 dashes in AI3's gens 2-3 and AI1's runs 1-6 despite presses (AI1's are partly its 7 fps) | AI3 (AI1 possibly) | - |
| 14 | Low | **Telemetry `introMs` runs long after run 1.** 4.7-5.8 s for run 1, then 18-290 s for later runs: it seems to include the wait at the Continue prompt | AI1, AI3 flagged it; all three exports show it | - |
| 15 | Low | **Small things.** The Lodestone has no description. A purple-robed figure in the square looks like an NPC but has no prompt. A coin spill from a hit has no "pick them up" cue | AI1, AI2, AI3 | - |

### What worked

- The tells reached all three: board and door tells, map icons and "Changed in generation N" lines, the death-spot bark, flowers on the doorstep. Every changed room any of them entered, they entered after its tell (11 of 11).
- The changed rooms read as changed: the flooded well yard, the market street wall coming down, the collapsed pot corridor, the scorched and regrown bramble path.
- The family framing landed: Maren's and Rowena's lines, Aldric's letter in the chest, the cairns, the Family tab, and the seal's history of the family's changes.
- Continue was quick (5-17 s) and one key.
- Dashing a chasm and smashing a cracked wall to a chest were each player's best play moments. The telegraph rings on rushers, casters, the swarm and the stag read clearly.
- AI3's stag spare, and coming back to find it alive with the gate open, was the strongest moment in any session.

## Also measure

### Agent leverage (O1)

| | Value |
|---|---|
| Director hours on M2 | not measured in the AI run |
| Features shipped and tested | not measured in the AI run |
| Agent hours | not measured in the AI run |
| Leverage | not measured in the AI run (see [17-leverage-m1-m2.md](../../../planning/game-design/17-leverage-m1-m2.md) for the M1 + M2 estimate) |

### Decisions per run (O9, P10-07)

| | AI1 | AI2 | AI3 |
|---|---|---|---|
| `gate.decisionsPerRun` | 0.25 | 1.0 | 1.0 |
| Push-or-bank moments seen | Banked twice (gen 1, gen 8). Lost 28 unbanked coins in gen 7: "Should have banked. Fair." | Banked four times (6, 8, 22, 48). Went home on 1 heart to bank in gen 3; pushed on with 25 coins on 1 heart in gen 4 and lost them, then went back for them in gen 5 | Banked 6 in gen 2 and 44 in gen 4. Went back to the death spot for the coins in gens 2 and 3 |
| Other choices seen | Which exit to follow (north for the opened wall, west for the flood, east as the only passable door) | Routes chosen from the Map's change lines and relic pouches; going back for cairns | Spare or slay the stag (spared); route through the forest by the white diamond markers |
| Said anything like "nothing to choose", "samey", "what do I spend this on"? | No. "In Hades I'd go again for the build; here I went again to see the room." | No. "How do I heal?" | No. "What's a lodestone? What does it do?" |

Runs don't look decision-free when they last long enough to choose. AI1's 0.25 comes from runs that ended in the first room. O9 stays where it is.

### Input latency

| Device | Input | Measured (ms) | Pass? |
|---|---|---|---|
| - | - | not measured in the AI run | - |

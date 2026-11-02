> **Honesty note:** This session was played by an AI (Claude, persona "AI3") driving a headless Chromium through Playwright, one batch of key presses at a time, looking only at screenshots. There is no reaction-time realism: between batches the game was usually paused (Esc) while the AI looked at the last screenshot, and early on it was not, so the game ran unattended for 10-20 seconds at a time. No sound was heard. The persona: a casual player who has dabbled in roguelites, isn't great at action games, dies a lot, gets lost, and gives up on things that aren't explained. Played blind (no source, planning or docs read before or during play). Treat everything below as a stand-in for a stranger, not as a real stranger.

# Observation sheet

## Session

| | |
|---|---|
| Session | AI3 |
| Date | 2026-11-02 |
| Build (commit or itch.io version) | Release build in scratchpad `playtest-build`, served with `vite preview` on port 5413 (repo at `fc7ac3d`) |
| Input | keyboard and mouse (keyboard for move/attack/dash/interact; mouse only moved to aim, and to click pause tabs) |
| Browser and OS | Headless Chromium (Playwright), SwiftShader WebGL, macOS host, 1280x720, muted |
| Recorded | n/a (300 screenshots taken; six are kept in [img/](img/), see Screenshots below) |
| Plays roguelites (which ones, in their words) | "I've tried a couple, Hades-ish things. I'm not very good at them." |
| Knows Adam? | no (AI stand-in; doesn't score as a real stranger) |
| Stopped at | about 49:20 wall clock (about 14 min of unpaused play) because: reached the seal, the game didn't say what to do next, and the effort budget was mostly used |
| Hints given | none |
| Director minutes (prep + call + notes) | n/a |

Time note: wall-clock times below are from page load (00:00). Because the AI paused between almost every batch, wall-clock time is about 3.5x real play time (telemetry: activeMs 841 s, pausedMs 2123 s). Screenshot numbers (`#NNN`) refer to the full frame set, which isn't in the repo; the six kept frames are under Screenshots below.

## Gate check

### A. Dash-smash unprompted

| | |
|---|---|
| Happened? | no |
| First time | - |
| What it looked like | Dash was used only to cross chasms (#077, #082, #194) and dodge telegraphed lunges (#205, #231, #277). Never dashed into pots or crates. Smashing was always sword swings. |
| Was anything requiring it? (enemy present, blocked path, a hint) | Chasms in pot corridor / dash-gap and ember hollow required a dash to cross; nothing suggested dashing *into* things. |
| How many separate times | 0 (telemetry `dashSmashes: 0` in every run; 8 dashes total, all in gen 4) |

### B. Run 2

| | |
|---|---|
| Died (first death) at | 01:57 (#017), market street, killed by a rusher |
| What they said about changes after death (live, before the questions) | "Huh, 'the ember hollow and one other place have changed'? I don't know where the ember hollow is." Then at the village in gen 2: "Oh, there's my grave thing with my coins." |
| Pressed "Continue as <heir>"? | yes |
| Time from death to Continue | 17 s (telemetry `deathToContinueMs` 16978) |
| What they did at the prompt (read the card, waited, pressed at once) | Read the death card, pressed Enter. |
| Did they go and look at a changed room? | yes, but by accident: went back to the market street because that's where they died and where the coins were |
| Which room, and how did they get there | Market street (opened wall), straight north through the village gate, 13 s into the run (telemetry `sawTell: true`) |
| Did they say it was changed, in their words? | Not really. Noticed the grave marker and coins, not the opened wall. Read Aldric's letter later in the chest (#031): "Oh that's sweet, he's leaving me notes." |

### C. M2: the forest across generations

| | |
|---|---|
| Route at the woodcutter camp (run 1 / 2 / 3) | Only reached the forest in gen 4: route A (fallen oak), then swarm hive, mushroom ring, thorn maze. Runs 1-3 never left the village ring. |
| Run 2: entered a changed forest room? | no (never reached the forest) |
| Run 3: entered a changed forest room? | no (died in the well yard 12 s in). Gen 4 entered ember hollow (collapsed) and guardian glade (overgrown), both after the tell was on screen |
| Read the heir's note at the inherited chest? | run 2 yes (Aldric's letter), run 3 no, run 4 no (telemetry `inheritedChestOpened` false for gens 3 and 4) |
| Found and used the Ember spell (Cast) unprompted? | no. Never found it; never pressed Q. Saw "Cast" only in the controls list. |
| Grandfather's chest (old shrine) | Not noticed. Found a shrine in the mushroom ring that gave a "Lodestone" (#219), with no text about what it does. |
| The Old Stag | reached in gen 4 at about 43:00 (#268); when it knelt: walked away (spared), deliberate. "I don't want to kill it, it's just a deer." |
| Walked the woodcutter shortcut home (gen 2+)? | no |

## Timeline

| Time | Tag | What happened | What they said |
|---|---|---|---|
| 00:00 | RUN | Page loaded straight into the village as Aldric, gen 1. No title screen, no controls prompt. (#001) | "OK, I'm just... in. Which buttons?" |
| 00:20 | CONF | Pressed Esc to look for controls. Found them at the very bottom of a long Settings page. The footer hint only talks about D-pad and A/B. (#003) | "Why is it telling me about a D-pad, I'm on a keyboard." |
| 00:40 | INH | Opened the chest by the house: Founder's gauntlets, note "smash things, bring coins home". (#007) | |
| 01:00 | | J smashed a pot, coin +1. Talked to Old Maren with E (prompt clear). (#010, #013) | "Mind the forest gate, the seal is past it. OK, go north." |
| 01:57 | DEATH | North gate into the market street; a rusher took all 3 hearts while the AI was not paused between screenshots. (#015-#017) | "I didn't even see it coming." (driving artifact, see Notes) |
| 02:11 | RUN | Continue as Cael (gen 2) after 17 s. | |
| 02:30 | CHG | Went north again; found Aldric's grave marker with 6 coins. Telegraph ring on a rusher; tried to dash, took 2 hits; swings didn't land. (#023-#027) | "Wait, why am I swinging at nothing?" |
| 03:30 | INH | Chest now holds Aldric's letter about the shop front and the ember hollow floor. (#031) | "Aw. I have no idea where these places are, though." |
| 04:00 | BANK CONF | Couldn't work out how to bank. Tried the house door, then E on the little box next to it: "+6 banked". (#033-#035) | "Oh, that box is the bank? Nothing said so." |
| 06:35 | DEATH | Pot corridor; one rusher hit, already at 1 heart, no way to heal. (#043-#045) | "I never got any hearts back." |
| 06:54 | RUN CHG | Continue as Osric (gen 3). Gate now "Barricaded", sign "The floor gave way". Opened the map (shows tells). Family tab: liked it. (#050-#053) | "Oh, it remembers everyone. That's nice." |
| 08:55 | DEATH | Well yard; dash didn't fire, swings went the wrong way, died 12 s into the run. (#054-#061) | "Three dead, zero kills. This is too hard for me." |
| 09:34 | RUN | Gen 4 (Nye). Turned on Assist: game speed 50%, damage taken 25%. (#063) | "Fine, easy mode." |
| 10:30 | CONF | Discovered that J swings toward the mouse cursor, not where you're walking. (#067-#068) | "Oh! The mouse aims. Nobody told me that." |
| 13:00 | JOY | First kill ever (dash-gap room), 3 hits, no damage. Crossed a chasm with X dash. (#077-#078) | "Finally!" |
| 15:00 | JOY | Saw a cracked wall with a chest behind it, aimed at it, smashed it open. (#084-#085) | "I'm a genius." |
| 16:30 | CONF | South exit of the cracked-wall room: walked onto the glowing stones at the bottom edge and pressed down for about 4 s; nothing happened, character half off the bottom of the screen. Drifting down-left eventually took me through. (#086-#090) | "Is this a door or not?" |
| 22:00 | CONF | Lost: thought I was in the market street, it was the back alley; the "stall room" was the barricaded market street. Map later sorted it out. | "These all look the same." |
| 25:00 | BANK | Banked 44 at the box. A "Barricaded" label floats right under the bank box. (#113) | "Is the bank barricaded now?" |
| 26:00 | CONF | Village west exit (to the flooded well yard): 4 tries, kept hugging the wall at the height of the "Water under the door" labels, the real opening is lower. (#114-#120) | "Where's the door? There's water and two signs that say the same thing." |
| 27:30 | | Well yard south exit (arrow at bottom) worked first try; cellar was a dead end with a chest. (#122-#126) | |
| 30:00 | | Chapel: caster fight, took 4 tries, it hid behind pillars. "Water under the door" label sat on top of my character. (#131-#140) | |
| 33:00 | JOY | Forest: sword cuts thorn hedges. Two blobs killed cleanly. (#152-#161) | "OK I'm getting the hang of it." |
| 35:00 | CONF | Map showed I was in "Bramble path"; I thought I was in "Broken lane". Found the hidden exit east to ember hollow by bumping along the trees; no marker. (#166-#169) | "I only found that by accident." |
| 36:00 | CONF | Ember hollow: one chest boxed in by trees (3 tries, gave up). Caster on a raised ledge with a chest I couldn't reach; kept shooting me. (#177-#192) | "How do I get up there? Forget it." |
| 39:00 | | Woodcutter camp, fallen oak, swarm hive: cleared a swarm of 6 flies. (#195-#214) | "That was stressful but OK." |
| 40:30 | | Mushroom ring shrine: "Lodestone". No explanation. (#219) | "What's a lodestone? What does it do?" |
| 42:00 | CONF | Thorn maze chest: the E prompt only appeared from the chest's right side; 4 tries. (#247-#259) | |
| 43:00 | JOY | The Old Stag, with a boss bar. Glowing chest beside it. Dodged its charge after reading the red ring. (#268-#284) | "A boss! With half a heart! OK, careful." |
| 45:30 | JOY | Stag knelt: "Walk away to spare / Strike to slay". Walked away. Prompt stayed until I left the room. (#285-#288) | "I'm not killing a deer." |
| 46:30 | JOY | Came back: stag standing calmly, gate north open. (#293) | "Oh, he's fine. And it opened the way. Nice." |
| 47:00 | JOY CHG | Seal stone: cutscene of floating room cards with captions of what each heir changed. (#295-#298) | "Oh wow, it's showing me my family's history." |
| 48:30 | CONF | Back in play next to the cracked seal. No message about what happens now. (#300) | "Did I win? Do I go home?" |
| 49:20 | | Stopped. Exported telemetry with F8. | |

## Confusion points

| Time | Where | What they tried | How long until they got past it |
|---|---|---|---|
| 00:20 | Start | Looked for controls; found them at the bottom of Settings; footer says D-pad/A/B | about 1 min |
| 02:30-10:30 | Every fight, gens 1-3 | Pressed J at enemies; swings went toward the idle mouse cursor | About 8 min and 3 deaths, until the AI noticed the sword follows the cursor |
| 04:00 | Village | How to bank coins (house door, then the box) | about 1 min |
| 06:35 | Pot corridor | Looked for any way to heal | never found one |
| 16:30 | Cracked-wall room, south exit | Pressed down on the glowing stones at the bottom edge | about 1 min; came through on a diagonal |
| 22:00 | Back alley / market street | Thought each room was a different one | Until the map at 35:00 |
| 26:00 | Village, west exit | Hugged the wall at label height | 4 tries, about 2 min |
| 36:00 | Ember hollow | Boxed-in chest; caster on unreachable ledge | gave up both |
| 40:30 | Mushroom ring | What the Lodestone does | never found out |
| 42:00 | Thorn maze | Chest with no E prompt | 4 tries |
| 45:30 | Guardian glade | Walked out of the ring to spare; prompt stayed | Left the room |
| 48:30 | Seal stone | What to do after the seal | never found out |

## Delight moments

| Time | What triggered it | Their reaction |
|---|---|---|
| 03:30 | Aldric's letter in the chest | "Aw, he's leaving me notes." |
| 06:54 | Family tab | "It remembers everyone." |
| 13:00 | First kill (after learning mouse aim) | "Finally!" |
| 15:00 | Smashing the cracked wall to a hidden chest | "I'm a genius." |
| 33:00 | Cutting thorn hedges with the sword | "Oh, I can cut these." |
| 45:30-46:30 | Spare/slay choice, then seeing the stag alive and the gate open | "He's fine. And it opened the way." |
| 47:00 | Seal cutscene with the family's changes | "It's showing me my family's history." |

## The three questions

1. What did you think changed after you died?
   > "The death card said some places changed, but I didn't know where they were, so at first I only noticed my grave with the coins. Later I saw the gate was barricaded and the well yard turned into a pond, and the letters in the chest told me about the shop and the hollow. I liked that my old guys left notes. I didn't really plan around it, I just bumped into it."
2. Why did you (or didn't you) start another run?
   > "Because it was one button and it felt like the family was going on, not like I lost. Honestly I almost quit after the third one, though. I kept dying and couldn't hit anything. Turning the game down in Assist and figuring out the mouse aims is what kept me going."
3. What was the most fun thing you did?
   > "Sparing the stag, and coming back to see him just standing there and the gate open. And smashing the cracked wall to get the chest."
4. (M2) Tell me about where you went in your later runs, and why.
   > "Runs two and three I just went back where I died, because that's where the coins were, and died again. In the last one I wandered: east through the pot room, round in a loop, then into the forest following those white diamond markers once I noticed them. I didn't really know which room was which until I opened the map."
5. (M2) Was there anything you went back to see?
   > "The stag. After I walked off I went back to check if he was OK."

## Quotes

- 00:20 "Why is it telling me about a D-pad, I'm on a keyboard."
- 08:55 "Three dead, zero kills. This is too hard for me."
- 10:30 "Oh! The mouse aims. Nobody told me that."
- 26:00 "Where's the door? There's water and two signs that say the same thing."
- 46:30 "Oh, he's fine. And it opened the way."
- 48:30 "Did I win? Do I go home?"

## Telemetry export

Exported with F8 (download caught by Playwright). Saved as [AI3-telemetry.json](AI3-telemetry.json) next to this file.

| From telemetry | Value |
|---|---|
| Runs started | 4 (gens 1-4; gen 4 still running at export) |
| Run 1 length | 102 s active (95 s game time) |
| Death spot (room) | Gen 1 market street (rusher); gen 2 pot corridor (weak rusher); gen 3 well yard (rusher) |
| Loot carried vs banked | Gen 1: 6 carried, 0 banked. Gen 2: 11 carried, 6 banked. Gen 3: 0/0. Gen 4: 285 picked, 44 banked, 77 spilled from hits. Total banked 50 |
| Rooms visited in run 2 | village, market street (opened wall), village, pot corridor |
| Continue pressed (`gate.continuePressed`) | yes |
| Death to Continue (`gate.deathToContinueMs`) | 16978 ms |
| Stopped at the prompt (`gate.endedWithoutContinue`) | no |
| Played into a room after Continue (`gate.secondRunEngaged`, supporting only) | yes |
| Changed rooms entered | 3 of 6 offered, all after the tell was seen (market street gen 2; well yard and guardian glade gen 4; ember hollow and pot corridor also entered in collapsed state in gen 4) |

Other telemetry worth noting: `dashes` was 0 in gens 1-3 even though Space was pressed in gens 2 and 3 (see the input-after-unpause finding). Targets: run length 1.04 min median (target 10-15, not met), first run 1.7 min (target 4+, not met), deaths before guardian 3 (met), bank rate 33% (target 40-70%, not met). Guardian outcome: spared; `sealBroken: true`.

## Notes and interpretation

### Real findings (bugs, exits, getting lost, fairness)

Ranked by how much they'd hurt a real stranger.

1. **Attack aims at the mouse cursor, and nothing says so.** J/Z swing toward the cursor, not toward the direction you walk. A keyboard player whose mouse is parked somewhere swings at empty air. That caused all three deaths and zero kills in gens 1-3 (telemetry: 15 attacks, 0 kills). Once the AI aimed with the mouse, fights were fine (18 kills in gen 4). A human holding the mouse would probably find this faster than the AI did, but a keyboard-only player won't, and there's no prompt. Suggest: aim at the nearest enemy or the move direction when no mouse has moved recently, or show a cursor reticle and a one-line "aim with the mouse" tip. Repro: start a run, leave the mouse at the top-left of the canvas, walk right next to an enemy on your right and press J; the swing arc goes up-left.
2. **Early runs are very short and feel unfair to a weak player.** Runs 1-3 lasted 102 s, 62 s and 15 s of active play. 3 hearts, rushers that take a full heart per hit, and no healing found anywhere. The persona nearly quit after gen 3 and kept going only after finding Assist (50% speed, 25% damage). The telegraph rings are clear, so the deaths were learnable, but only after the aiming problem was solved.
3. **Village west exit is hard to find in the flooded state.** The "Water under the door" pool and its two overlapping labels sit higher than the actual opening; 4 tries to get through (#114-#120). The same label later sat on top of the character in the chapel (#131).
4. **South exit of the cracked-wall room.** Walking straight down onto the glowing stones at the bottom edge did nothing for about 4 s; the character was half cut off by the bottom of the screen, and the camera didn't pan to show the rest. Getting through took a diagonal (#086-#090). Other south exits (well yard to cellar #122, market street to village #107) worked first try and the camera scrolled, so this looks like one room's trigger or framing, not all south exits.
5. **Getting lost between similar village rooms.** The AI mixed up back alley and market street, and broken lane and bramble path; telemetry shows its mental map was wrong for about 10 minutes. The map fixed it, but only when opened.
6. **Input dropped right after unpausing.** Keys pressed in the first ~200 ms after Esc-resume are ignored (move, attack, dash and M all dropped; a 250-300 ms wait fixed it). Telemetry shows 0 dashes in gens 2-3 despite Space presses. Most humans won't act that fast after unpausing, but someone who pauses to read a telegraph and then reacts will feel it. Repro: pause next to a chasm, press Esc then Space+D within 100 ms; no dash.
7. **Smaller UX gaps:** controls only discoverable at the bottom of Settings; the pause footer hint is gamepad-only on keyboard; Left/Right arrows don't switch pause tabs on keyboard (needed the mouse). Banking at the box isn't signposted, and a "Barricaded" label floats under the bank box (#113). The Lodestone has no description. Chest E-prompt range is tight (#247-#259). One chest in ember hollow looked reachable but was boxed in by trees, and a caster's ledge chest had no visible way up.
8. **No ending beat after the seal.** The seal cutscene was the best moment of the session, but afterwards play just resumes with no "what now" (go home? new generation?). The spare action also had no confirmation until coming back to the room.

### What worked

- Death to Continue was quick (17 s) and the family framing landed: Aldric's letter, the grave marker with coins, the Family tab and the seal history all got a reaction.
- Most exits were clear: glowing stones and floor arrows read well, including bottom-of-screen arrows in the well yard and market street. The white diamond markers led to the stag once noticed.
- Telegraph rings on rushers, casters, the swarm and the stag were readable and made deaths feel fair once aiming was understood.
- The stag's spare/slay prompt was clear, and seeing it alive with the gate open was the strongest delight moment.

### Artifacts of how the game was driven (don't weight these)

- **Gen 1 death:** the AI didn't pause between screenshot batches, so the game ran for 10-20 s at a time with nobody at the controls. A human would at least have moved.
- **Movement amounts were guesses:** each move was a key held for a fixed number of ms, judged from a still screenshot, so overshooting doors, bumping trees and "4 tries to open the chest" overstate how hard positioning is.
- **Mouse aim:** the AI never moved the mouse in gens 1-3 because it played keyboard-only. That's realistic for some players, but a human with a hand on the mouse would probably have found mouse aiming within one fight.
- **Input after unpause:** pausing before every batch made the unpause input drop happen far more often than it would for a human.
- **Time:** wall clock is about 3.5x real play because of constant pausing. Game speed was at 50% for gen 4, which also stretches gen 4.
- **No audio:** any audio cues (hits, telegraphs, boss) were unheard.
- **Quotes and answers** are written in the persona's voice from the AI's in-play notes, not spoken by a person.

## Screenshots

![Cracked-wall room: stuck at the south exit (finding 4)](img/ai3-01-south-exit-stuck.jpg)

*Cracked-wall room: stuck at the south exit (finding 4)*

![The swing follows the mouse cursor, not the walk direction (finding 1)](img/ai3-02-attack-follows-mouse.jpg)

*The swing follows the mouse cursor, not the walk direction (finding 1)*

![A caster's telegraph](img/ai3-03-caster-telegraph.jpg)

*A caster's telegraph*

![The Old Stag kneels: spare or slay](img/ai3-04-stag-spare-or-slay.jpg)

*The Old Stag kneels: spare or slay*

![The stag spared, the gate north open](img/ai3-05-stag-spared-gate-open.jpg)

*The stag spared, the gate north open*

![The seal stone's family history](img/ai3-06-seal-history.jpg)

*The seal stone's family history*

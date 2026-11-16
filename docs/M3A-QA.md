# M3a fresh-eyes QA

A play-through of the integrated M3a build (the river and the ruined bridge) by
a teammate who built none of it ([#290](https://github.com/adamsilverstein/a-new-adventure/issues/290)).
The brief is [15-m3-brief.md](../planning/game-design/15-m3-brief.md).

**Result: no Blocks. Two Highs, three Mediums, eight Lows.** Nothing stopped
play or lost progress. Both Highs are about a player being robbed of something
M3a is built round: the troll's toll and talk, and finding the river at all.

| | Count |
|---|---|
| Block | 0 |
| High | 2 |
| Medium | 3 |
| Low | 8 |

## What was played, and how

- **Build:** `main` at 0cc6913 with [#333](https://github.com/adamsilverstein/a-new-adventure/pull/333)
  (`m3a-integration`, 6e8ea68) and [#332](https://github.com/adamsilverstein/a-new-adventure/pull/332)
  (`m3a-integration-fixes`, e47383a) merged locally. The release build
  (`npm run build`, served by `vite preview`), not the test build, so no URL flags.
- **Browser:** Playwright Chromium, headless, muted, on the GPU, 1280x720.
- **Input:** real keyboard events (`W A S D`, `J`, `E`, `Space`, `M`, `Esc`, the
  arrow keys) and mouse clicks on the pause menu's tabs. A screenshot and the text on
  screen were read after each step.
- **Kingdoms:** three saves, all from a fresh start.

| Kingdom | Seed | Generations | What it covers |
|---|---|---|---|
| K1 | 4189143238 | 1 to 5 | Forest seal, waystone, the full river walk, the toll paid (gen 2), fight then spare (gen 3), a friendly crossing in a flood year (gen 4), the gift (gen 5) |
| K2 | 4189143238, forked from K1 at the start of gen 2 | 2 to 4 | Fight then slay (gen 2), the fallen bridge, the cairn and the ford (gen 3), a flood year (gen 4) |
| M2 save | 2906189907 | 2 | A save written by the M2 release build (forest seal broken, one death), loaded into this build |

The release build picks its own seed, so a finding is given by room, state and
what the family had done, not by seed alone. None of the findings depends on
the seed.

**Where debug actions were used.** `window.__game` actions stood in for long
stretches, and each one is listed under [Not covered](#not-covered) with what
it skipped. In short: the forest between forest-edge and the guardian glade was
jumped, the stag was brought low with emitted blows, the heir was healed when on
one heart during the room walks and the troll fights, two of the six handoffs
used `nextGeneration`, and later generations jumped to the room under test. The
game clock was held still between steps while each screenshot was read. Every
door, chest, prompt, toll, seal and spare in the findings was done with a real
key press.

## High

### H1. Walking onto the ruined bridge starts the troll fight before a player can stop

**Did:** walked north from bridge-foot through the door to the ruined bridge,
holding the move key as a player does.

**Happened:** the heir arrives at z = 11.5 and the deck (the fight's floor)
starts at z = 11, half a metre on. At walking speed that is about 70 ms. Holding
`W` for 200 ms after the room changed left the heir at z = 9.5 with the fight
already started: the bar is up, the toll post is shut (`toll.open` false) and
the troll is closing. Stepping back off the deck does not undo it. The only way
back to a troll that will talk or take the toll is to leave the room and come
in again, which nothing suggests.

So a first-time player never sees the "Talk" or "Pay 30" prompts, and the
choice the bridge is built on (pay, fight or walk away) is made for them by the
door. The mended bridge has the same arrival point and the same deck, and its
prize chest sits on the deck.

**Expected:** the heir arrives with room to stop, look and choose. Either the
arrival point sits further back from the deck, or the fight starts only once
the heir is clearly on it.

**Reproduce:** any kingdom where the troll is alive and not friendly. From
bridge-foot, hold `W` through the north door and let go a moment after the room
changes. Seen three times: K1 generation 2 (first visit), K1 generation 2 again
with the 200 ms hold measured, K2 generation 2. Entering with two 50 ms taps
stops the heir at z = 11.5 with the troll on guard and both prompts available,
which is how the toll was paid for this report.

![The fight has started 1.8 s after walking in](pr-media/290/h1-bridge-fight-on-arrival.jpg)
![The same door entered with two short taps: the troll waits and will talk](pr-media/290/h1-bridge-arrival-point.jpg)

### H2. Nothing tells a player the river is open, or how to get back to it

**Did:** broke the forest seal as a first heir, then started later runs in the
village as later heirs, and loaded an M2 save whose seal was already broken.

**Happened:**

- After the forest seal breaks, the caption is still M2's: "The seal is broken.
  Go home and tell the family." The river door has unsealed and both waystones
  have lit, and no line says so. The river seal, by contrast, does say what is
  next ("The castle gate stands ahead, still shut.").
- The waystones are never named or explained. An unlit one shows no prompt. A
  lit one says "Travel", not where to. The generation card, the heir's note,
  Old Maren and Pip never mention them or the way to the river.
- Every run starts in the village with the lit waystone at the very bottom edge
  of the screen, where only its tip shows. It has no marker or pin.
- An M2 save loads cleanly with both waystones lit, and nothing announces it.
  That player's last instruction was "Go home and tell the family", their seal
  room is fifteen rooms away, and the villagers talk only about the forest.

**Expected:** the forest seal's caption points at what opened (the door beside
the seal, and the stone that takes the family home and back), the way the river
seal's caption points at the castle gate. The village waystone is in view, or
pinned, when a run starts. Someone in the village says the stone will carry the
heir to the seal.

**Reproduce:** a fresh kingdom, break the forest seal and read the caption; then
die and look at the village on the next run. Or load any M2 save with the forest
seal broken.

![The caption after the forest seal breaks](pr-media/290/h2-forest-seal-caption.jpg)
![The start of a run from an M2 save: the lit waystone is the tip at the bottom edge, centre](pr-media/290/h2-village-waystone-at-spawn.jpg)

## Medium

### M1. The map's "what changed" line is off screen for river rooms

**Did:** opened the map (`M`) and moved the selection up to the river with the
arrow keys, at 100% and 200% text.

**Happened:** the line that describes the selected room ("Willow gate, the
river. Changed in generation 2: Willow saplings have grown up over the lawn.")
sits under the whole map, inside the same scrolling panel. At 100% text in
generation 2 the panel shows 429 px of 749 px, and with a river room selected
the line is at y = 800 on a 720 px screen. At 200% text in generation 5 the
panel shows 389 px of 2,343 px and the line is at y = 2,223. The arrow keys move
the selection, not the scroll, so a keyboard or gamepad player can pick a
changed river room and never read what changed.

**Expected:** the description stays in view while a room is selected, for
example pinned under the tab row or above the footer.

**Reproduce:** any kingdom that has seen the river. Open the map, press Up
until a river room is selected.

![Willow gate selected at 100% text: no description in view](pr-media/290/m1-map-caption-off-screen.jpg)
![The map at 200% text: two rows of rooms fit](pr-media/290/m1-map-200.jpg)

### M2. "First visit, and you swing at me?" when the heir only stepped onto the deck

**Did:** walked onto the deck on the family's first visit, without attacking
(see H1).

**Happened:** Old Tollan says "First visit, and you swing at me? Charming."
Nobody swung. On a later visit the same step gets "Oi. That's my bridge you're
stamping on.", which fits.

**Expected:** a first-visit line that fits both ways of starting the fight, or
one line for a step and one for a swing.

**Reproduce:** first meeting with the troll, step onto the deck. Seen in K1
generation 2 and K2 generation 2. The line is `fight-first` in
`story/content/troll.ts`, picked for any fight that starts on a first meeting.

### M3. "Something on the other side has to change first" on a door that never opens again

**Did:** in K2, after the troll was slain and the bridge had fallen, reached the
river seal by the old ford and tried the seal room's south door, back towards
the bridge.

**Happened:** "Barred shut. Something on the other side has to change first."
The span is in the river for good, so nothing will change. The same line shows
on the toll house's ford door in base, where the thing that has to change is the
river's level or the bridge, not the far side of that door.

**Expected:** a line that says why: the bridge is gone on the seal side, and the
ford is too deep on the toll house side.

**Reproduce:** slay the troll, die, reach river-seal by toll-house and old-ford,
press `E` at the south door.

![The river seal's south door after the bridge fell](pr-media/290/m3-fallen-bridge-door.jpg)

## Low

- **L1. The heir's note says "I felled the troll" twice.** K2, generation 3:
  "I felled the troll, and its bridge fell with it. Take the old ford now. I
  felled the troll. Its club lies by a cairn at the bridge foot now." The
  bridge and the bridge foot each bring their own line, and both always change
  together.
- **L2. "Fell in the bridge foot", "fell in the river seal", "fell in the seal
  stone".** The card, the note, Old Maren, Pip and the family tree all use
  "in the" for every room. It reads wrongly for these three (K1 generations 4
  and 5, the M2 save).
- **L3. At 200% text, Old Tollan's speech bubble covers Old Tollan.** Standing
  at the toll post, the bubble sits over the troll's head and body until the
  line clears. The bar, the "30 needed" chip and the toll prompt are all fine
  at 200%. ![At the toll post, 200% text](pr-media/290/l3-bubble-over-troll-200.jpg)
- **L4. "Dropped 12 coins - grab them!" is cut off at the screen edge.** Hit on
  the weir's islet, by the east wall, the label runs off the right of the
  screen. ![The label on the weir's islet](pr-media/290/l4-coins-label-clipped.jpg)
- **L5. The minimap grows over the room.** By generation 4 it is about 210 by
  190 px. In flooded willow-gate it hides part of the deep backwater by the east
  door, the one thing the note warns about, and in ferry-landing the ferry
  door's tell ring sits half under it. A fall costs nothing, so this is small. ![Flooded willow-gate](pr-media/290/l5-minimap-over-backwater.jpg)
- **L6. The screen-reader line says "Inherited" for every item.** A chest find,
  a shrine offer and the troll's gift are all announced as "Inherited: Lantern
  moth" and so on (`hud.announce.item`).
- **L7. After paying and then sparing, the next heir's note doesn't mention the
  sparing.** K1: Hild paid, Cael fought and spared. The bridge was already
  mended, so no room changed for the sparing, and Della's note lists seven
  changes and no word of the troll. The troll itself and the family tree do
  say it. This handoff used `nextGeneration`, so the generation card was not
  seen.
- **L8. Rushers are on the heir about 1.5 s after the door.** 1.5 s after
  arriving, a rusher was already winding up 2 m away in reed-shallows and
  ferry-landing, and within 2 to 3 m in mill-race, toll-house and otter-holt.
  A new player is hit before they have read the room. Hearts were topped up
  during these walks, so this is an observation, not a count; integration's
  hits table has the numbers.

## What held up

- **The whole river walks.** All fifteen rooms were entered through their doors
  in base (willow-gate was overgrown by then), the south bank out and the
  islands back, then the islands again the other way in generation 4. No dead
  end, no gap that can't be crossed, no place the heir stuck. An exit marker or
  an edge pin showed for the way on in every room screenshot that was read, and
  the sealed, barred and ferry doors each showed a prompt or a line.
- **Chests.** All fourteen base chests and the river shrine opened, with the
  prompt from the side the heir arrives on, including both hidden chests in otter-holt behind their
  cracked walls, the bar chest in old-ford and the islet chest in the weir.
- **The toll.** The prompt reads "Pay 30 / You carry 8", a short pouch is
  refused with "30 needed" and a line, a swing by the post does not pay or start
  anything, and `E` pays: 154 to 124, the troll steps aside and says so.
  ![The toll prompt with a short pouch](pr-media/290/held-toll-prompt.jpg)
- **The troll's four memories.** Paid: the next heir meets a wary troll who
  names who paid ("Hild came with a full pouch. Yours rattles, Cael.") on a
  mended bridge. Spared: "Old Tollan spared." and a line at once, a friendly
  troll and no toll for the next heir, and the bridge iron handed over two
  generations after the sparing. Slain: no troll again, the span down, a cairn
  and a prize at the bridge foot, the ford door open, and the river seal broken
  by a heir who never met it. Left mid-fight: the troll resets and will talk.
  ![The fallen bridge in the next generation](pr-media/290/held-fallen-bridge.jpg)
- **The fight.** A chase-and-swing heir who never dodges brought it low in 46
  and 49 s of real time with three slams and two or three stuck clubs, losing
  about 1.5 hearts. The brief's target is 25 to 45 s, and these times include
  the script's own delays.
- **Both seals** broke on a real interact, and the river seal's caption says
  what is next.
- **Generations.** Four real deaths and two debug handoffs across two kingdoms.
  Every changed room showed a tell on the doors into it (flood ripples, the
  mended hammer, the cairn, overgrowth, scorch). The card, the note and Old
  Maren named the changes, the flood year had its own badge and lines, and the
  family tree recorded the toll, the sparing, the passing, the gift and the
  flood.
- **Prizes in changed states.** Opened with a real key in flooded willow-gate,
  stepping-stones, fisher's hut, heron-island and weir, overgrown seal-stone,
  the cairn, the fallen bridge's hoard, the mended bridge and collapsed
  mill-race. Flooded stepping-stones and fisher's hut are still crossable by
  dashing.
- **Deflect.** The hint shows at the first perched caster, and two timed swings
  sent two bolts back and killed the caster.
- **Items.** The kingfisher feather gives a second dash and the HUD shows both
  charges; the lantern moth, the reed whistle from the river shrine and the
  bridge iron all arrived with their lines. Minnow notices the feather.
- **An M2 save** loads with no errors: both waystones lit, the river door open,
  the troll's lines and the family tree right.
- **Screens at 200% text.** The death card, the toll prompt, the troll's bar
  and the family tree all fit.
- **No page errors** in any session.

## Not covered

- **Gamepad.** A real controller was plugged into the machine and in use, and
  its input reached the headless page, so the gamepad was hidden from the game
  for every session in this report. Nothing here was played on a pad.
- **Sound.** Muted throughout.
- **The forest.** Walked from the village to forest-edge only. The glade was
  reached with `enterRoom`, and the stag was brought low with emitted blows,
  then spared on foot. The forest seal was broken with a real interact.
- **Fights as a person plays them.** Room fights and both troll fights were a
  script pressing real keys (walk at the nearest enemy, swing), never dodging,
  with a debug heal whenever the heir was on one heart. So hits per room, run
  length and how hard the river feels were not measured. Dying to the troll was
  not tried.
- **Handoffs.** Four were real deaths (K1 1 to 2 and 2 to 3, K2 2 to 3 and 3 to
  4). K1 3 to 4 and 4 to 5 used `nextGeneration`, which skips the death card's
  sentence, so the card after a sparing and after a friendly crossing was not
  read.
- **Travel in later generations.** From generation 3 on, the room under test
  was reached with `enterRoom`, then walked.
- **States not reached:** every silted state; ferry-landing cleared, the ferry
  shortcut and the ferryman's coin; mill-race cleared and the miller's family;
  the scorched and overgrown river states other than toll-house and willow-gate;
  flooded reed-shallows, old-ford and ferry-landing (changed in a kingdom but
  not walked). Collapsed mill-race was reached by editing the save's room
  state, not by play. Collapsed weir and overgrown drowned-orchard were not
  walked.
- **Prizes not opened:** the troll's garden basket and the overgrown
  willow-gate basket (the walk helper stuck on a crate and a tree, and they
  were not retried), the scorched toll-house and cleared otter-holt prizes.
- **Items not found:** skipping stone, willow band, ferryman's coin. Ember was
  not found either, so "spells and deflected bolts never slay" was not tried.
- **Screens:** the deflect hint and the map's river band were not checked at
  200% beyond the map finding above; only 1280x720 was used.
- **Timing.** The game clock was held between steps, so nothing here speaks to
  frame rate, input latency or run length.
- **The published page.** The local release build was played, not the itch page.

# surprises/

One event in each life that isn't on the map (#588). There are three kinds here: the ambush, the wounded traveller and the runaway. The ambush's numbers are in `SURPRISE` in [`rules.ts`](rules.ts), the traveller's in `TRAVELLER` in [`traveller.ts`](traveller.ts), the runaway's in `RUNAWAY` in [`runaway.ts`](runaway.ts).

| | |
|---|---|
| Emits | `doors:shut` (world/ drops planks across the open doors, or lifts them), `enemy:reinforce` (enemies/ brings a wave in), `surprise:warned` (world/ leans the grass in), `surprise:called-off` (it came to nothing before the doors slammed), `surprise:started`, `surprise:ended`, `heal:request` (a heart for a win), `hearts:give` (combat/ takes the heart the traveller needs), `loot:give` (the purse, and what was in the runaway's chest), `cinematic:request`, `fx:sound`, `bark:show`, `fx:shake`, `fx:impact` |
| Consumes | `hearts:given`, `kingdom:reset`, `surprise:started`, `room:entered`, `room:exited`, `player:died`, `chest:opened`, `item:granted`, `cinematic:started`, `cinematic:ended`, `generation:started`, `intro:finished`, `run:started`, `enemy:telegraph`, `player:damaged` |
| Reads | `world/rooms` data, `ctx.entities` (the heir, and who is left alive), the danger level |
| Writes | `kingdom.systems.surprises`: rooms walked into this life, whether it has happened, the last one, the last traveller met, the life each kind was last met in, and what runaways got away with |

- **Which:** `pickSurprise`, by seed and generation: an ambush half the time, else a traveller or a runaway, never the kind the family met last, never a traveller for the first heir, and none while the last still waits with a purse. A kind the family has gone more than four lives without comes next, so each comes round within six, and the traveller as soon as nobody waits.
- **When:** after 1 to 4 rooms that could hold it, picked by seed and generation, it is armed in every such room until it springs. So it finds every heir who goes on, wherever they go. It never springs in the same room two lives running, and a reload doesn't bring a second one.
- **Where:** `mayAmbush`: forest and river rooms with nobody living in them, no guardian, no tank, no seal, no stash and nothing being taught.
- **One big surprise a life:** `surprise:started` for any other event (the river drawing back, ebb/) marks this life's as done, so no ambush follows it. ebb/ does the same the other way round.
- **It springs** once the room is clear, with the heir at least `startGap` from every door and on two hearts or more: far enough that one who runs for a door still sees the birds go up first. An heir who finishes the fight beside the way out is left alone, and it waits for the next room. Never while they are in reach of something they could use (a shrine, a chest, a waystone), nor for `reading` seconds after one has given them something, so nobody is hit while they read. Nor where too little ground can be walked to them from (`fitsAmbush`). On the river an enemy cut off by water, a bowman on an islet, doesn't count as part of the room (`cutOff`), and holds back until the ambush is over; before that it never sprang there.
- **It holds its breath** while the heir can't act (a cutscene, the card between lives): nothing starts, slams or comes in until they can.
- **The dread:** for a second and a half first. Eyes light up in the hedge where each enemy will come out, the grass leans in on the heir and the edges of the room darken; after `hush` seconds of that the birds burst out of the trees. They fly round the heir, never across them. An heir who runs for a door has the planks fall in front of them, and the rest of the dread still plays before the first wave. One who gets out in that time has escaped it, and it waits in the next room.
- **The breakout:** the doors slam with a shake and dust, and each enemy leaps from the hedge where its eyes were. It does no harm until it has landed. When it is won the planks topple and the birds come back.
- **Reduced motion:** only the eyes and the darkening; enemies come up where they stand, and the planks are simply gone.
- **The waves:** `AMBUSH_WAVES` in [`world/rooms/ambush.ts`](../world/rooms/ambush.ts), two for each danger level (#569). A new family's second wave waits for the last of the first. From level 1 it is bigger, comes while one of the first still stands, and as many as fit come out of the hedge on the heir's other side. An heir who dashes over a gap in the dread is followed: the next wave picks its places again. They arrive 4.5 to 7 m from the heir where the floor allows (up to 10 m on the other side), out of a hedge that is on screen and not beside a door, and hunt from any distance. Their ids count as added (`isAdded`), so they pay half and don't make the room likelier to change.
- **In sight (#710):** nobody lands under a touch button, the hearts, the purse or off the picture. Places are picked by `Stage.view()`, and looked at again as they leap, since the picture moves with the heir (`landInSight`). It doesn't spring where too little clear floor is left.
- **No softlock:** the doors open when both waves are beaten, when the heir leaves or dies, when a wave is due and they are under two hearts, after 20 seconds with nobody near or attacking them, and after 90 seconds whatever happens. Both are real seconds, at any game speed, and stop with the pause menu. A reload opens them too.

## The wounded traveller

- **Where:** they sit in the room as the heir walks in, on the camera's side of something solid, on dry ground, at least 3 m from doors and from every enemy, those danger adds at any level too, and as near the ways through as that allows (`seatFor` in [`seat.ts`](seat.ts)). Nobody is shut off by them: a way past stays 1.6 m wide, or as wide as the room had there. A room with no such place is passed over. They aren't a damageable, so nothing can hurt them.
- **Helping** costs one heart, named on the prompt. The prompt shows only once every enemy in the room is down and Use and Attack have been let go of for `still` seconds, so a press meant for the fight buys nothing. An heir who would have less than a whole heart left is told to go on, and keeps what they have.
- **At once:** the heir kneels, the traveller gets up and thanks them.
- **The next heir** finds them in the village square with a purse, given once, and hears who stopped. It doesn't matter how the heir who helped died or went home: the promise is saved with the press.
- **Not helping** costs nothing. The next heir who passes finds a cairn there, and one line. If the room has flooded or grown over since, it is on the nearest ground that is still dry and leaves a way past (`restFor`).

## The runaway

- **What:** a small horned beast with a chest on its back breaks out of the hedge, crosses the room past the heir and dives into another. It attacks nobody and takes nothing. It springs in the same rooms as an ambush, after the same quiet, also for an heir on their last heart.
- **Not a fight:** it is a `breakable`, so no alarm, no mark at the edge of the screen and no "room not clear". It is outlined in gold, where everything that attacks is outlined in blue, and its coins clink as it runs.
- **One blow**, dash or spell and it drops the chest for `coins`, and runs on without.
- **Catching it:** it does 5.8 m/s to the heir's 7. Scripted heirs on a touch stick who start late and steer badly catch about four in ten; ones who know the controls nine. An heir at full stride drops back to the ordinary run as it breaks out.
- **The way** (`runawayRoute` in [`route.ts`](route.ts)): out of a hedge on screen, 1.8 to 4.5 m past the heir, over floor they can walk on, and never into the near hedge, where the chest would lie under the foot of the screen, nor behind anything tall. It starts and ends on dry ground (`ctx.entities.dry`). With no such way from where they stand, it looks again a second later.
- **If it gets away**, half the coins lie where it dived in, under a glint, for the first later heir who comes by, on dry floor in sight, at least 3 m from every enemy that may stand there, danger's too: the nearest such place (`chestSpots`). Every chest that got away is kept until it is found, and one that is won or found is only saved as gone once loot/ has the coins. Getting away is saved as it breaks out, so a reload, a death or walking out in the middle counts as got away.

What the ambush looks like is [`stage.ts`](stage.ts): four instanced draws and one dark overlay, all empty until it springs.

Debug: `__game.surprise`, `__game.do('armSurprise')` arms an ambush in this room and `__game.do('armSurprise', 'runaway')` a runaway, `__game.do('seatTraveller')` seats a traveller there.

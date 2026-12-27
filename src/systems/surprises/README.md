# surprises/

One event in each life that isn't on the map (#588). So far there is one kind, the ambush. The numbers are in `SURPRISE` in [`rules.ts`](rules.ts).

| | |
|---|---|
| Emits | `doors:shut` (world/ drops planks across the open doors, or lifts them), `enemy:reinforce` (enemies/ brings a wave in), `surprise:warned` (world/ leans the grass in), `surprise:called-off` (it came to nothing before the doors slammed), `surprise:started`, `surprise:ended`, `heal:request` (a heart for a win), `bark:show`, `fx:shake`, `fx:impact` |
| Consumes | `surprise:started`, `room:entered`, `room:exited`, `player:died`, `chest:opened`, `item:granted`, `cinematic:started`, `cinematic:ended`, `generation:started`, `intro:finished`, `run:started`, `enemy:telegraph`, `player:damaged` |
| Reads | `world/rooms` data, `ctx.entities` (the heir, and who is left alive), the danger level |
| Writes | `kingdom.systems.surprises`: rooms walked into this life, whether it has happened, and the last one |

- **When:** after 1 to 4 rooms that could hold it, picked by seed and generation, it is armed in every such room until it springs. So it finds every heir who goes on, wherever they go. It never springs in the same room two lives running, and a reload doesn't bring a second one.
- **Where:** `mayAmbush`: forest and river rooms with nobody living in them, no guardian, no tank, no seal, no stash and nothing being taught.
- **One big surprise a life:** `surprise:started` for any other event (the river drawing back, ebb/) marks this life's as done, so no ambush follows it. ebb/ does the same the other way round.
- **It springs** once the room is clear, with the heir at least `startGap` from every door and on two hearts or more: far enough that one who runs for a door still sees the birds go up first. An heir who finishes the fight beside the way out is left alone, and it waits for the next room. Never while they are in reach of something they could use (a shrine, a chest, a waystone), nor for `reading` seconds after one has given them something, so nobody is hit while they read. Nor where too little ground can be walked to them from (`fitsAmbush`). On the river an enemy cut off by water, a bowman on an islet, doesn't count as part of the room (`cutOff`), and holds back until the ambush is over; before that it never sprang there.
- **It holds its breath** while the heir can't act (a cutscene, the card between lives): nothing starts, slams or comes in until they can.
- **The dread:** for a second and a half first. Eyes light up in the hedge where each enemy will come out, the grass leans in on the heir and the edges of the room darken; after `hush` seconds of that the birds burst out of the trees. They fly round the heir, never across them. An heir who runs for a door has the planks fall in front of them, and the rest of the dread still plays before the first wave. One who gets out in that time has escaped it, and it waits in the next room.
- **The breakout:** the doors slam with a shake and dust, and each enemy leaps from the hedge where its eyes were. It does no harm until it has landed. When it is won the planks topple and the birds come back.
- **Reduced motion:** only the eyes and the darkening; enemies come up where they stand, and the planks are simply gone.
- **The waves:** `AMBUSH_WAVES` in [`world/rooms/ambush.ts`](../world/rooms/ambush.ts), two for each danger level (#569). A new family's second wave waits for the last of the first. From level 1 it is bigger, comes while one of the first still stands, and as many as fit come out of the hedge on the heir's other side. An heir who dashes over a gap in the dread is followed: the next wave picks its places again. They arrive 4.5 to 7 m from the heir where the floor allows (up to 10 m on the other side), out of a hedge that is on screen and not beside a door, and hunt from any distance. Their ids count as added (`isAdded`), so they pay half and don't make the room likelier to change.
- **No softlock:** the doors open when both waves are beaten, when the heir leaves or dies, when a wave is due and they are under two hearts, after 20 seconds with nobody near or attacking them, and after 90 seconds whatever happens. Both are real seconds, at any game speed, and stop with the pause menu. A reload opens them too.

What it looks like is [`stage.ts`](stage.ts): four instanced draws and one dark overlay, all empty until it springs.

Debug: `__game.surprise`, `__game.do('armSurprise')` arms it in this room.

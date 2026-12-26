# surprises/

One event in each life that isn't on the map (#588). So far there is one kind, the ambush. The numbers are in `SURPRISE` in [`rules.ts`](rules.ts).

| | |
|---|---|
| Emits | `doors:shut` (world/ drops planks across the open doors, or lifts them), `enemy:reinforce` (enemies/ brings a wave in), `surprise:warned` (world/ leans the grass in), `surprise:started`, `surprise:ended`, `heal:request` (a heart for a win), `bark:show`, `fx:shake`, `fx:impact` |
| Consumes | `room:entered`, `room:exited`, `player:died`, `chest:opened`, `item:granted` |
| Reads | `world/rooms` data, `ctx.entities` (the heir, and who is left alive), the danger level |
| Writes | `kingdom.systems.surprises`: rooms walked into this life, whether it has happened, and the last one |

- **When:** after 2 to 5 rooms that could hold it, picked by seed and generation, it is armed in the next such room. So it finds every heir who goes on, wherever they go. It never springs in the same room two lives running, and a reload doesn't bring a second one.
- **Where:** `mayAmbush`: forest and river rooms with nobody living in them, no guardian, no tank and nothing being taught.
- **It springs** once the room is clear, with the heir away from the doors and on two hearts or more. Never while they are in reach of something they could use (a shrine, a chest, a waystone), nor for `reading` seconds after one has given them something, so nobody is hit while they read.
- **The dread:** for about a second first, birds burst out of the trees, the grass leans in on the heir, eyes light up in the hedge where each enemy will come out, and the edges of the room darken. An heir who runs for a door has the planks fall in front of them. One who gets out in that second has escaped it, and it waits in the next room.
- **The breakout:** the doors slam with a shake and dust, and each enemy leaps from the hedge where its eyes were. It does no harm until it has landed. When it is won the planks topple and the birds come back.
- **Reduced motion:** only the eyes and the darkening; enemies come up where they stand, and the planks are simply gone.
- **The waves:** `AMBUSH_WAVES` in [`world/rooms/ambush.ts`](../world/rooms/ambush.ts), two for each danger level (#569). They arrive 4.5 to 7 m from the heir where the floor allows, as near a hedge as they can, and hunt from any distance. Their ids count as added (`isAdded`), so they pay half and don't make the room likelier to change.
- **No softlock:** the doors open when both waves are beaten, when the heir leaves or dies, and after 90 seconds whatever happens. A reload opens them too.

What it looks like is [`stage.ts`](stage.ts): four instanced draws and one dark overlay, all empty until it springs.

Debug: `__game.surprise`, `__game.do('armSurprise')` arms it in this room.

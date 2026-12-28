# loot/ - owner #6

Coins sprayed from breakables, chests and enemies, magnet-pulled into the carried pouch, banked at the family house, and left as a relic where an heir falls for the next heir to recover. The repeated choice is **push on or bank it**, so banking is a small ceremony and a fat pouch looks (and is) at risk.

| | |
|---|---|
| Emits | `loot:dropped`, `loot:picked`, `loot:banked`, `relic:dropped`, `relic:recovered`, `pouch:spent` / `pouch:refused` (answers to `pouch:spend`), `fx:rumble` (on bank) |
| Consumes | `magic:changed` (`mods.magnetRadius` scales the magnet, `mods.relicBonus` multiplies recovered relics), `pouch:spend` (the toll), `loot:strew` (coins laid or thrown down a dry river bed, #588), `river:drained` (which coins on the bare bed are the river's own), `loot:wash` (the river takes those, and leaves all others on the bank, #717), `bank:request` (an heir staying home, #589: the pouch and loose coins go in the bank), `breakable:smashed`, `chest:opened` (not `inherited`), `enemy:died`, `player:damaged` (spill), `player:died` (relic), `grudge:beaten` (the relic it had), `room:entered` / `room:exited`, `kingdom:reset` (drops the pouch), `cinematic:started` / `cinematic:ended` (the sack leaves the shot; `kingdom:reset` and `run:started` bring it back), window `pagehide` and `visibilitychange` |
| Writes | `ctx.run.pouch`, `kingdom.bank`, `kingdom.relics`, `kingdom.systems.loot` (and `save()` on bank, relic drop and recovery, and on `pagehide` while carrying), the `<roomId>:bank` interactable, Rapier bodies on `Layer.pickup`, scene objects `loot:coins`, `loot:pouch`, `loot:bank-fx`, `loot:relic:<id>`, overlay `.loot-float` |
| Reads | `world/rooms` (prop `loot` values, the `bank` prop of the current state, room size), `ctx.entities.player` (feet position, `facing`, `controllable`) |

## Flow

```mermaid
flowchart LR
    S[smash / chest / kill] -- loot:dropped --> C[coins spray<br/>Rapier balls]
    C -- settle 0.3 s, within 3.2 m --> M[magnet pull] -- loot:picked --> P[(ctx.run.pouch)]
    P -- interact at bank --> B[(kingdom.bank)]
    P -- hit: spill 15% --> C
    P -- player:died --> R[(kingdom.relics)]
    R -- later heir walks onto it: relic:recovered --> C
```

## Rules ([`tuning.ts`](tuning.ts), [`rules.ts`](rules.ts))

- **Values.** Breakables and chests use their prop's `loot` (chests fall back to 12 normal, 25 hidden; a breakable without one drops 1, a cracked wall none). Enemies: weak rusher 2, rusher 4, caster 5. The inherited chest drops nothing; generation/ fills it.
- **Coins.** A drop splits into 1/5/10/50 coins, as many small ones as fit under 14 per drop. Bigger coins are bigger, not just another colour. They spray as balls that collide with static geometry only, biased along the hit direction.
- **Magnet.** After 0.32 s a loose coin within 3.2 m of a controllable heir flies to their body centre, accelerating, and is collected. Coins that fall into a pit fly to the heir. Coins still loose when the heir leaves a room are swept into the pouch (one `loot:picked` with `dropId: 'room-exit'`).
- **Sack.** The pouch rides on the heir's back as a sack that swells with the coins, capped at about half a metre across (from 40-odd coins), so it reads as a pack and not a second body from the game camera (QA P4). It shrinks out of shot during cinematics, so close-ups like the grandfather's chest frame the heir alone; the coins stay in the pouch.
- **Spill.** A non-lethal hit knocks 15% of the pouch (1-12 coins) out as loose coins that wait 1.1 s before the magnet takes them. Set `SPILL.fraction = 0` to turn it off. Its "Dropped N coins - grab them!" line, like every `.loot-float` line, is centred on its point but slides in from the screen's edge, so a hit by a wall still reads in full (#339). A second hit's line takes the place of the first's. In a fight with a guardian (`guardian:fighting`), or with an enemy in the room up (`entities.foeUp()`, #709), the line would lie over the next blow, so loot/ says nothing and hud/ shows "-N" beside the pouch. "+N from Aldric", where a stolen cape comes home, goes where it covers least of the beaten enemy and keeps off the heir, the HUD and the caption that comes with it; with no such place it isn't shown (#701).
- **Giving to the village (#700).** By the unfinished house, then by the path, one press moves banked coins to `kingdom.given`, never more than the project standing unfinished needs, saves, and sends `village:given`. The prompt names the coins; with nothing banked it says what is wanted. An heir gives to one project (#749, `kingdom.gaveTo`): once it is done, the next one's sign says "For the next heir". It buys no hearts, damage or magic.
- **Bank.** The `<roomId>:bank` interactable sits on the `bank` prop of the room's current state (the village). Always usable and `labelled`, so hud/ shows "Bank coins" beside the key (#211). Banking moves the whole pouch, saves, plays a coin arc into the bank with a ring and "+N banked"; an empty pouch floats "No coins to bank" instead.
- **Relics.** On `player:died` the pouch, plus any coins still loose in the room, becomes a relic at the heir's feet (clamped inside the room), saved at once. An enemy slain after that, by something still in the air, adds its coins to it until the next heir is on the card, and `relic:dropped` tells the new total. On a river bed that is bare for now (`ctx.entities.washed`) it is drawn at their feet and saved on the bank, where the next heir can reach it. At most 3 relics; the oldest is lost. A cairn, sack and pulsing light pillar mark it, with "Aldric fell here / N coins" when close. The pillar is out while an heir's fall is watched (`ctx.time.fall`), so it doesn't stand across the close-up. Only a **later generation** recovers it, by walking within 1.3 m: it bursts into coins that go to the **pouch**, so they still have to be carried home.
- **Relic bonus.** A recovered death relic pays `relic.coins x mods.relicBonus`, to the nearest coin and never less than it held (the ferryman's coin: x1.25 for one, x1.4 for two, by magic/'s 0.6 curve). The extra coins burst out with the rest and go to the pouch. A reload's own pouch (in `systems.loot.left`) pays back as it was, so a reload can't grow coins. `relic:recovered.coins` stays what the fallen heir left, which is what the family tree records; the bonus shows in the relic's `loot:dropped` value and the "+N from Aldric" float.
- **Coins an enemy has (#638).** While `kingdom.grudge` names a relic, the coins are on that enemy: the relic stays in `kingdom.relics`, but no cairn is drawn, no heir can walk onto it, and it is never the oldest one dropped at the limit of three. `grudge:beaten` bursts it open where the enemy stood, with the relic bonus. A grudge that ends any other way leaves an ordinary cairn where the heir fell.
- **Spend (the toll).** `pouch:spend { requestId, coins, reason }` gets exactly one answer, emitted before the request's `emit` returns:
  - `pouch:spent` when `coins` is a whole number of at least 1 and `ctx.run.pouch` covers it. The coins leave the pouch; `pouch` in the answer is what's left.
  - `pouch:refused` otherwise, with the pouch untouched. **All or nothing:** a short pouch pays nothing, not part. Only the pouch counts; coins still loose on the floor or mid-magnet don't.
  - A repeat of a `requestId` that already paid this session is ignored (no answer, no charge), so a double press can't pay twice. That is the only request with no answer. A refused id may retry and is answered again. `kingdom:reset` forgets the ids.
  - loot/ doesn't save on a spend, but updates `systems.loot.carried` before answering, so a save in the answer's handler (guardian/ recording `paid`) can't leave the spent coins behind as a reload relic.
  - No sound or text from loot/: the sack shrinks with the pouch; `toll-coins` and any prompt are the requester's.
- **Reload (QA P5).** Every step the slice `kingdom.systems.loot.carried` holds the pouch plus loose coins, the room and the heir's feet, so any checkpoint save carries it, and the tab hiding saves it once more. An heir who comes back to where they were (#830, generation/'s README) has it in the pouch again. One who starts in the village instead finds it as a relic there ("Aldric left this here", a sack and light pillar but no cairn) and is saved at once. It was not a death, so its id goes in `systems.loot.left` and the **same heir** may recover it, as can any later one. story/ tells the two apart by the pouch's generation: the living heir's own gets its own place line, not the fallen heir's (#417). Banking, death and `kingdom:reset` clear `carried` first, so a reload never doubles a pouch or carries one into a new kingdom. No `relic:dropped` fires for it: hud/ reads that event as part of the death veil. Smashed pots stay smashed for the heir who comes back (`systems.life`); only chests and walls persist for the family (`room.cleared`).

## Contract notes

- `loot:dropped` is one event per drop at the drop's origin (`sourceId` is the breakable / chest `<roomId>:<propId>`, enemy id, relic id, `pouch` for a spill, or `debug`). `loot:picked` is one per coin, with the coin's position at the moment of pickup and the new pouch total.
- The pouch also goes **down** without a `loot:*` event on a spend (`pouch:spent`), a spill (a `loot:dropped` with `sourceId: 'pouch'` follows) and on death (`relic:dropped`). HUD should read `ctx.run.pouch` rather than sum events.
- Positions in `kingdom.relics` are room-local feet positions (y = 0).

## Debug

`__game.loot` (`{ coins, looseValue, relics, left, carried, bankSpot, banking }`), `__game.do('bank')` (banks from anywhere), `__game.do('spend', coins, reason?)` (returns `'pouch:spent'` or `'pouch:refused'`), `__game.do('dropLoot', value, x?, z?)` (sprays at the heir by default), `__game.pouch`, `__game.bank`, `__game.kingdom.relics`.

# loot/ - owner #6

Drops, coin pickups (spray impulse and magnet pull), the carried pouch, banking at the family house, relics left at death and recovered by later heirs.

| | |
|---|---|
| Emits | `loot:dropped`, `loot:picked`, `loot:banked`, `relic:dropped`, `relic:recovered` |
| Consumes | `breakable:smashed`, `enemy:died`, `chest:opened` (non-inherited), `room:entered` (bank interactable, relic pickups), `player:died` |
| Writes | `ctx.run.pouch`, `kingdom.bank`, `kingdom.relics`, the bank and relic interactables |
| Reads | `world/rooms` data (prop `loot` values, bank position) |

Notes
- Death flow timing: on `player:died` drop the relic synchronously; generation/ starts the next heir after its delay (whole handoff under 10 s).
- juice/ adds sparkle and jingle on your events; the coins themselves are yours.
- Debug: `__game.do('bank')`, `__game.pouch`, `__game.bank`.

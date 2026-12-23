# juice/ - owner #3

Hit-stop, screen shake, debris physics, sparks and coin sparkle, sound requests, pad rumble, persistent scuff marks. Sound itself is audio/'s: juice emits `fx:sound` with the recipe's cue and audio/ plays it.

| | |
|---|---|
| Emits | `fx:sound` (one per recipe with a sound, same cue at most every 0.03 s) |
| Consumes | `fx:impact`, `fx:shake`, `fx:rumble`, `fx:hitstop`, plus gameplay events: `combat:hit`, `breakable:smashed`, `wall:broken`, `enemy:hit`, `enemy:died`, `spell:attack` (a scorch when `burns`), `player:dash`, `player:damaged`, `player:died`, `loot:dropped`, `loot:picked`, `room:entered`, `room:exited`, `kingdom:reset`, `settings:changed` |
| Writes | `ctx.time.hitStop()`, `ctx.camera.userData.shake` (`{x,y,z}` offset; camera/ adds it), scene objects (`juice:debris`, `juice:sparks`, `juice:flash`, `juice:scuffs`), Rapier bodies on `Layer.debris`, `kingdom.room(id).scuffs` (last 30 per room) |
| Reads | `ctx.settings` (`screenShake`, `rumble`), `prefers-reduced-motion`, `ctx.entities.player` (pickup sparks home on the heir), `ctx.entities.currentRoomId` |

## How it works

Every reaction is a **recipe** in [`recipes.ts`](recipes.ts): hit-stop frames, shake trauma, debris, sparks, sound, rumble, flash and an optional persistent mark. Tune feel there. Gameplay events map to recipes in `index.ts`; `fx:impact` maps by `kind` (`hit`, `smash`, `dash`, `land`, `death`) and scales by `strength`.

| Event | Hit-stop | Feel |
|---|---|---|
| `breakable:smashed` | 3 | a smash cue by material (`smashSoundFor`: pot, crate, stone, bramble, log), shards in the hit direction, dust, flash, scuff mark. Smashes in one tick share a debris budget (1, 1/2, 1/3...) |
| `wall:broken` (or a smashed `*wall*`) | 5 | boom, stone shards, crack mark. Played once even though world/ (`wall-1`) and combat/ (`village:wall-1`) both report it |
| `combat:hit` on a `neutral` target that survives | 2 | thud, dust, small shake, so a wall that takes three swings answers each one |
| `enemy:hit` | 2 | hit, white sparks along the hit |
| `enemy:hit` with `shrugged`, not a killing blow or a swarm critter | 2 | thud, dust, half the shake and no flash |
| `enemy:died` | 4 | crunch, bone shards, trampled ground |
| `player:damaged` / `player:died` | 4 / 8 | hurt sting, red sparks, big rumble; death leaves trampled ground |
| `player:dash` | - | whoosh, dust kicked out behind |
| `loot:dropped` / `loot:picked` | - | gold sparkle / jingle (audio/ climbs it a semitone per quick pickup), sparks homing on the heir |

- Everything visual runs on real time in `frame()`, so sparks and shake keep moving through hit-stop. Debris bodies stay frozen with the rest of physics, which is the freeze-frame.
- Shake: trauma (0-1), offset grows with trauma squared, max 0.35 m. Multiplied by `settings.screenShake` (0 = off) and by 0.4 under `prefers-reduced-motion`.
- Rumble only when `settings.rumble` is on. Sound cues, their pitch variation and volume live in audio/ (see its README).
- Scuffs are `{x, z, r, kind, generation}` in the save. They are drawn on room entry and fade with age, so grandad's marks look older. One mesh holds a room's marks ([`scuffs.ts`](scuffs.ts)), so they cost one draw call however many there are: worn earth with heel drags where something fell or smashed, char where Ember burst, cracks under a broken wall. Rims fade out by per-corner alpha, since a hard dark edge read as a pit. juice/ mutates the save but does not call `save()`; they persist at the next checkpoint (room enter, death, bank).
- Shaders are compiled at init so the first smash doesn't hitch.

## Using it from other systems

- Prefer emitting your gameplay event and letting juice react. Use `fx:impact` only for moments juice doesn't already hear about (a landing, a boss slam), otherwise effects double up.
- Coins as *value* belong to loot/ (spawn, spray impulse, magnet, pickup). juice/ only adds sparkle, jingle and flash on `loot:dropped` / `loot:picked`, so emit `loot:picked` with the coin's position at the moment of pickup.

## Debug

`__game.juice`: `{ trauma, shakeOffset, shakeMultiplier, reducedMotion, debris, sparks, flash, scuffs, sfx: {crunch, jingle, ...} (cues requested), hitStops, lastHitStop, rumbles, impacts }`.

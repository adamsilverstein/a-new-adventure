# juice/ - owner #3

Hit-stop, screen shake, drawn hit marks, debris physics, sparks and coin sparkle, sound requests, pad rumble, persistent scuff marks. Sound itself is audio/'s: juice emits `fx:sound` with the recipe's cue and audio/ plays it.

| | |
|---|---|
| Emits | `fx:sound` (one per recipe with a sound, same cue at most every 0.03 s) |
| Consumes | `fx:impact`, `fx:shake`, `fx:rumble`, `fx:hitstop`, `fx:puff` (dust, no sound: where a beaten enemy goes; with `kick`, a little earth from a running foot), plus gameplay events: `combat:hit`, `breakable:smashed`, `wall:broken`, `enemy:hit`, `enemy:armour-broken`, `enemy:died`, `spell:attack` (a scorch when `burns`), `player:dash`, `player:damaged`, `player:died`, `loot:dropped`, `loot:picked`, `room:entered`, `room:exited`, `kingdom:reset`, `settings:changed` |
| Writes | `ctx.time.hitStop()`, `ctx.camera.userData.shake` (`{x,y,z}` offset; camera/ adds it), scene objects (`juice:marks`, `juice:debris`, `juice:sparks`, `juice:puffs`, `juice:flash`, `juice:scuffs`), Rapier bodies on `Layer.debris`, `kingdom.room(id).scuffs` (last 30 per room) |
| Reads | `ctx.settings` (`screenShake`, `rumble`), `prefers-reduced-motion`, `ctx.entities.player` (pickup sparks home on the heir), `ctx.entities.currentRoomId` |

## How it works

Every reaction is a **recipe** in [`recipes.ts`](recipes.ts): hit-stop frames, shake trauma, kick, drawn mark, debris, sparks, sound, rumble, flash and an optional persistent mark. Tune feel there. Gameplay events map to recipes in `index.ts`; `fx:impact` maps by `kind` (`hit`, `smash`, `dash`, `land`, `death`) and scales by `strength`.

| Event | Hit-stop | Feel |
|---|---|---|
| `breakable:smashed` | 3 | a smash cue by material (`smashSoundFor`: pot, crate, stone, bramble, log), shards in the hit direction, dust, flash, scuff mark. Smashes in one tick share a debris budget (1, 1/2, 1/3...) |
| `wall:broken` (or a smashed `*wall*`) | 5 | boom, stone shards, crack mark. Played once even though world/ (`wall-1`) and combat/ (`village:wall-1`) both report it |
| `combat:hit` on a `neutral` target that survives | 2 | thud, dust, small shake, so a wall that takes three swings answers each one |
| `enemy:hit` | 3 | hit, a gold inked star, streaks along the hit, a small kick |
| `enemy:hit` with `amount` 2 or more | 5 | the same sound; a bigger star that breaks into inked rays, a harder kick |
| `enemy:hit` right after its `enemy:armour-broken` | 9, never trimmed | the biggest mark there is: a star, then slabs flung in a ring with the middle left open; the hardest kick |
| `enemy:hit` with `shrugged`, not a killing blow or a swarm critter | 2 | thud, a dull bracket on the near side, a little dust, no flash |
| `enemy:died` | 6 | crunch, the biggest star, bone shards, trampled ground. The body's fall is enemies/' |
| `gift:blocked` | from combat/ | the shrug's dull mark where the blow met the shield, chips off the boards, three times as many when it splits |
| `player:damaged` / `player:died` | 6 / 10 | hurt sting, a crimson and ink star, red streaks, big rumble; death leaves trampled ground |
| `player:dash` | - | whoosh, dust kicked out behind |
| `loot:dropped` / `loot:picked` | - | gold sparkle / jingle (audio/ climbs it a semitone per quick pickup), sparks homing on the heir |

- Everything visual runs on real time in `frame()`, so sparks and shake keep moving through hit-stop. Debris bodies stay frozen with the rest of physics, which is the freeze-frame.
- **One scale of weight:** pause, kick and mark grow together from shrugged to hit, heavy, kill, armour knocked off. The kick jolts the view along the blow, holds through the pause and springs back, so the two read as one blow.
- **Pauses are rationed** ([`pause.ts`](pause.ts)): blows in one step share the longest pause, and a flurry through a big group gets shorter and shorter ones. A press inside a pause is kept and acted on after it (`e2e/juice.spec.ts`).
- **Marks** ([`marks.ts`](marks.ts)) are flat drawn shapes from `src/art/strokes.ts`, stepped at 30 a second. Marks that land together shrink after the first, so a swing through a crowd stays readable. They write no depth and draw at `STROKE_ORDER`, one under the enemies' red rings (`WARNING_ORDER`), so they never hide a ring. player/ draws the heir again between the two (`HEIR_ORDER`) while blows land, so they never hide the heir either. Give any new ground warning `WARNING_ORDER`.
- **Nothing is made per hit:** marks, sparks, puffs and shards (bodies and meshes) are pooled at init.
- Shake: trauma (0-1), offset grows with trauma squared, max 0.35 m. Multiplied by `settings.screenShake` (0 = off) and by 0.4 under `prefers-reduced-motion`.
- Rumble only when `settings.rumble` is on. Sound cues, their pitch variation and volume live in audio/ (see its README).
- **The heir's fall** ([`core/fall.ts`](../../core/fall.ts), #637): from the killing blow to the next heir's card, about 2 s at a quarter speed (`ctx.time.slow`) while the colour drains in towards the heir, all but the red they wear, and comes back out from the next heir. juice/ starts and ends the clock (`ctx.time.fall`), which stands still while paused; camera/ comes in by it, hud/ times the words by it, world/ hides its edge arrows. `src/art/look/drain.ts` paints the drain over the finished frame (`overdraw`). It also dims the grey world, and lays a soft shadow round the heir so they lie on the ground. The HUD's name plate and a guardian's bar fade with the colour. Under `prefers-reduced-motion` the colour fades everywhere at once and the camera stays put.
- Scuffs are `{x, z, r, kind, generation}` in the save. They are drawn on room entry and fade with age, so grandad's marks look older. One mesh holds a room's marks ([`scuffs.ts`](scuffs.ts)), so they cost one draw call however many there are: worn earth with heel drags where something fell or smashed, char where Ember burst, cracks under a broken wall. Rims fade out by per-corner alpha, since a hard dark edge read as a pit. juice/ mutates the save but does not call `save()`; they persist at the next checkpoint (room enter, death, bank).
- One of each effect is drawn too small to see on the first frames of each room, so the first smash doesn't wait for a shader.

## Using it from other systems

- Prefer emitting your gameplay event and letting juice react. Use `fx:impact` only for moments juice doesn't already hear about (a landing, a boss slam), otherwise effects double up.
- Coins as *value* belong to loot/ (spawn, spray impulse, magnet, pickup). juice/ only adds sparkle, jingle and flash on `loot:dropped` / `loot:picked`, so emit `loot:picked` with the coin's position at the moment of pickup.

## Debug

`__game.juice`: `{ trauma, shakeOffset, shakeMultiplier, reducedMotion, marks (kinds on screen), debris, sparks, flash, scuffs, sfx: {crunch, jingle, ...} (cues requested), hitStops, lastHitStop, rumbles, impacts }`.

`__game.do('refillPauses', frames)` gives the pause budget that many real frames. `step()` passes no real time, so a test that plays a fight by hand and measures it calls this after each step, or later pauses shrink to a frame.

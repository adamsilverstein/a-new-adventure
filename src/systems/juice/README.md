# juice/ - owner #3

Hit-stop, screen shake, debris physics, coin-spray sparkle, crunch and jingle placeholders (WebAudio), pad rumble, persistent scuff marks.

| | |
|---|---|
| Emits | none required |
| Consumes | `fx:impact`, `fx:shake`, `fx:rumble`, `fx:hitstop`, plus gameplay events: `breakable:smashed`, `enemy:hit`, `enemy:died`, `player:dash`, `player:damaged`, `loot:dropped`, `loot:picked`, `wall:broken` |
| Writes | `ctx.time.hitStop()`, `ctx.camera.userData.shake` (`{x,y,z}` offset; camera/ adds it), scene objects for debris/particles, `kingdom.room(id).scuffs` (keep bounded, e.g. last 30 per room) |
| Reads | `ctx.settings` (`screenShake`, `rumble`, `volume`) |

Notes
- Coins as *value* belong to loot/ (spawn, spray impulse, magnet, pickup). Juice adds the sparkle, jingle and flash on `loot:dropped` / `loot:picked`. If you want to tune the magnet feel, ask loot/ for constants.
- Use `frame(alpha, realDt)` for effects that must keep moving during hit-stop.
- Debris: Rapier bodies on `Layer.debris`, filtered not to collide with the player.

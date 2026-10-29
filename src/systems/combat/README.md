# combat/ - owner #5

Hit resolution, health, hearts, knockback, invulnerability frames, death. Shares owner with enemies/ but is a separate folder so player-vs-pot and enemy-vs-player rules live in one place.

| | |
|---|---|
| Emits | `combat:hit`, `player:damaged`, `player:died`, `enemy:hit`, `enemy:died`, `breakable:smashed` |
| Consumes | `player:attack`, `enemy:attack`, `enemy:projectile` (TODO), `run:started` (refill hearts) |
| Writes | `Damageable.health`, `ctx.run.hearts` / `maxHearts` |
| Reads | `ctx.entities.damageables`, `ctx.settings.damageTaken` (applied to damage on the heir only) |

Notes
- Owners of damageables (player/, enemies/, world/) only react via `onHit` / `onDeath`; they never emit hit or death events themselves.
- Teams: the heir hits enemies and neutral breakables; enemies hit only the heir.
- Debug: `__game.do('damagePlayer', n)`.

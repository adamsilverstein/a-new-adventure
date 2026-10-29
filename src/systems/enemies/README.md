# enemies/ - owner #5

Two enemy types, melee rusher and ranged caster, plus the onboarding `weak-rusher`. Cool outline; a red tell flash, a closing ground ring and a squash (or a growing orb) before attacking, so the tell reads without colour.

| | |
|---|---|
| Emits | `enemy:spawned`, `enemy:telegraph`, `enemy:attack`, `enemy:projectile`, `fx:impact` (a swing swats a projectile) |
| Consumes | `room:entered` (spawn from `ROOMS[roomId].states[stateId].spawns`), `room:exited` (despawn), `player:attack` (swats projectiles), `combat:hit` (a projectile that landed is spent) |
| Writes | enemy damageables (`kind: 'enemy'`, `team: 'enemy'`, `subkind: 'rusher' \| 'caster' \| 'weak-rusher'`, id `roomId:spawnId`), scene objects |
| Reads | `ctx.entities.player`, `world/rooms` data (room size and blocks as obstacles) |

Behaviour ([`ai.ts`](ai.ts), numbers in [`tuning.ts`](tuning.ts))
- Spawn: 0.7 s harmless fade-in. Enemies killed this run stay dead when the heir walks back in.
- Rusher: chases inside aggro range, then winds up (0.55 s, aim locked at the start), lunges, and sends one `enemy:attack` mid-lunge. Dash or side-step during the tell to dodge. Then a 0.8 s recovery window.
- Caster: holds 5-8 m from the heir and circles; every 2.4 s it winds up (0.6 s, tracks aim) and fires a slow (6.5 m/s) projectile. Projectiles stop at walls and pillars, not gaps.
- Projectiles are simulated here. Touching the heir sends one `enemy:attack` (id = projectile id); if combat/ lands it, the shot is spent, otherwise (dash i-frames) it flies on. The heir's swing destroys them.
- Any hit staggers an enemy and cancels its wind-up: aggression is rewarded.
- Enemies have no physics bodies: they avoid walls, pillars, rubble, platforms and gaps from room data, keep apart from each other, and stop at the heir.

Debug: `__game.enemies`, `__game.projectiles`, `__game.do('spawnEnemy', kind, x, z)`, `__game.do('clearEnemies')`.

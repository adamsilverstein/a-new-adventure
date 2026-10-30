# enemies/ - owner #5

Three enemy types, melee rusher, ranged caster and the swarm (#57), plus the onboarding `weak-rusher`. Cool outline; a red tell flash, a closing ground ring and a squash (or a growing orb) before attacking, so the tell reads without colour.

| | |
|---|---|
| Emits | `enemy:spawned`, `enemy:telegraph`, `enemy:attack`, `enemy:projectile`, `fx:impact` (a swing swats a projectile), `fx:sound` (`swarm-buzz` with each swarm tell; `strength` is the share of a full swarm still alive) |
| Consumes | `room:entered` (spawn from `ROOMS[roomId].states[stateId].spawns`), `room:exited` (despawn), `player:attack` (swats projectiles), `combat:hit` (a projectile that landed is spent) |
| Writes | enemy damageables (`kind: 'enemy'`, `team: 'enemy'`, `subkind: 'rusher' \| 'caster' \| 'weak-rusher' \| 'swarm'`, id `roomId:spawnId`, or `roomId:spawnId.index` per swarm critter), scene objects |
| Reads | `ctx.entities.player`, `world/rooms` data (room size and blocks as obstacles) |

Behaviour ([`ai.ts`](ai.ts), numbers in [`tuning.ts`](tuning.ts))
- Spawn: 0.7 s harmless fade-in. Enemies killed this run stay dead when the heir walks back in.
- Rusher: chases inside aggro range, then winds up (0.55 s, aim locked at the start), lunges, and sends one `enemy:attack` mid-lunge. Dash or side-step during the tell to dodge. Then a 0.8 s recovery window.
- Caster: holds 5-8 m from the heir and circles; every 2.4 s it winds up (0.6 s, tracks aim) and fires a slow (6.5 m/s) projectile. Projectiles stop at walls and pillars, not gaps.
- Projectiles are simulated here. Touching the heir sends one `enemy:attack` (id = projectile id); if combat/ lands it, the shot is spent, otherwise (dash i-frames) it flies on. The heir's swing destroys them.
- Swarm ([`swarm.ts`](swarm.ts)): `count` critters (default 6, at most 8), 2 hit points each, hovering in a loose cloud about 2.8 m from the heir with neighbours about 1.4 m apart, so one swing reaches one or two of them, not the whole swarm (QA H3). A dash still pops each critter it touches outright. Every 1.4-2.2 s the group tells: it bunches tight about 1.9 m from the heir and buzzes (jitter, faster wings, red pulse and one closing ground ring for the group) for 0.7 s, then the two critters nearest the heir dart in for a quarter heart each (aim locked at launch). The bunch (neighbours 0.6 m apart) is the dash-smash moment: dash contact pops critters like pots (combat/), and any hit during the tell scatters the swarm and cancels the nip. One `enemy:telegraph` per group tell, with the id of a live critter. **Stings (#132):** between group nips, every 1-1.6 s one critter from the flank, out past a swing's reach (1.2-3.2 m) and not hit in the last 0.6 s, buzzes and pulses alone for 0.45 s (its own `enemy:telegraph` and a quiet `swarm-buzz`), then darts at where the heir stood, for a quarter heart. A hit during its buzz stops it. So a heir mashing at the near side can be stung from the other, and a plain chase-and-swing heir with no items loses about half a heart to a swarm of six. Idle critters hover up to about 2.2 m from the spawn point, so place an authored swarm about 8 m from each door's arrival point; `validateRooms()` only checks the spawn point's 6 m. Each critter is its own enemy for `enemy:died` (id `room:spawn.index`); generation/ (#97) and telemetry (#100) group them by spawn, so a swarm is one fight and one kill.
- Any hit staggers an enemy and cancels its wind-up: aggression is rewarded.
- Enemies have no physics bodies: they avoid walls, pillars, rubble, platforms and gaps from room data, keep apart from each other, and stop at the heir.

Debug: `__game.enemies`, `__game.swarms` (state, alive, centre), `__game.projectiles`, `__game.do('spawnEnemy', kind, x, z, count?)` (count for `swarm`), `__game.do('clearEnemies')`.

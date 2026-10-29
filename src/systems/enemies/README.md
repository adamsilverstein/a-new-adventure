# enemies/ - owner #5

Two enemy types: melee rusher and ranged caster (plus the onboarding `weak-rusher`). Red tell flash before attacking, cool outline.

| | |
|---|---|
| Emits | `enemy:spawned`, `enemy:telegraph`, `enemy:attack`, `enemy:projectile` |
| Consumes | `room:entered` (spawn from `ROOMS[roomId].states[stateId].spawns`), `room:exited` (despawn) |
| Writes | enemy damageables (`kind: 'enemy'`, `team: 'enemy'`, `subkind: 'rusher' | 'caster' | 'weak-rusher'`), scene objects |
| Reads | `ctx.entities.player`, `world/rooms` data |

Notes
- Attacks are requests; combat/ resolves them. Death removal happens in your damageable's `onDeath`.
- Use `ctx.rng.fork('enemies')` for anything random.

# player/ - owner #2

The heir controller: move, dash, attack, smash, interact. Input feel target: under 50 ms input to visible response.

**Also owns:** `src/core/input/bindings.ts` (actions and default bindings).

| | |
|---|---|
| Emits | `player:spawned`, `player:attack`, `player:dash`, `player:dash-ended`, `player:interact` |
| Consumes | `run:started` (make controllable), `room:entered` (teleport to `spawn`) |
| Writes | `ctx.entities.player` (the `PlayerHandle`), the `player` damageable |
| Reads | `ctx.input`, `ctx.entities.interactables` |

Notes
- Attacks are requests: emit `player:attack` with a hit circle; combat/ decides what was hit. Smashing is attacking (or dashing into) a breakable.
- `PlayerHandle.controllable` is false while dead; combat/ calls the player damageable's `onDeath`.
- Stub has no physics body. Replace with a Rapier kinematic character controller against world/'s static colliders (`Layer.static`).

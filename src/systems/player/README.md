# player/ - owner #2

The heir controller: move, dash, attack, smash, interact. Input feel target: under 50 ms input to visible response (`e2e/player.spec.ts` measures it).

**Also owns:** `src/core/input/bindings.ts` (actions and default bindings).

| | |
|---|---|
| Emits | `player:spawned`, `player:attack`, `player:dash`, `player:dash-ended`, `player:interact` |
| Consumes | `run:started` (make controllable), `room:entered` (teleport to `spawn`) |
| Writes | `ctx.entities.player` (the `PlayerHandle`), the `player` damageable, one Rapier capsule collider (`Layer.player`) |
| Reads | `ctx.input`, `ctx.camera` (mouse aim only), `ctx.entities.interactables`, `ctx.entities.damageables` (breakables a dash passes through) |

## Verbs

| Verb | Behaviour |
|---|---|
| Move | Snappy: about 40 ms to most of run speed (7 m/s), same to stop. A little step bounce in the visual. |
| Dash | Instant, about 3.4 m in 0.16 s along the stick (or facing), exits at run speed, 0.12 s cooldown. Passes through breakables and enemies; stopped by static walls. Cancels attack recovery. |
| Attack | Three-hit combo inside 0.45 s, the third bigger. Short lunge, movement slowed while recovering. With the mouse in use it aims at the pointer, else along the stick or facing. |
| Dash strike | Attack mid-dash: one big hit (radius 1.4, damage 2) that ends the dash. This is the dash-smash. |
| Smash | Attacking a breakable, or dashing through one: the dash emits one `player:attack` centred on each breakable it passes (once per breakable per dash). |
| Interact | Nearest enabled interactable within its radius. |

Dash and attack presses are buffered for 0.2 s, so a press slightly early still fires.

## Contract notes

- **`PlayerHandle.position` is the feet** (y = 0). Event payload positions use the body centre (y = 0.85).
- `PlayerHandle.dashing` is true for the dash's duration. combat/ may use it for i-frames; world/ may use it to let a dash cross a gap.
- `PlayerHandle.facing` may be set by others (tests, cutscenes); the controller reads it each step.
- Attacks are requests: `player:attack` carries a hit circle; combat/ decides what was hit. There is no attack kind in the payload: combo hits, dash strikes and dash smashes are all `player:attack`.
- Collision: walking is blocked by `Layer.static`, `Layer.enemy` and `Layer.breakable` colliders; dashing only by `Layer.static`.
- `PlayerHandle.controllable` is false while dead; combat/ calls the player damageable's `onDeath`. The body tips over; `run:started` restores it.
- Visual nodes: the root `heir` group sits at the simulated position; `heir-rig` beneath it carries interpolation, bounce, squash and the swing arc. juice/ can attach to either.

## Tuning and debug

Feel constants live in `tuning.ts`. While playing: `__game.do('tunePlayer', { dashSpeed: 24 })`; read them with `__game.playerTuning`. `__game.player` shows `dashing`, `combo`, `recovery`, `facing`, `velocity` and `interactTarget` (useful for hud/'s interact prompt).

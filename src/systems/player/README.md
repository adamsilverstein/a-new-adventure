# player/ - owner #2

The heir controller: move, dash, attack, smash, interact. Input feel target: under 50 ms input to visible response (`e2e/player.spec.ts` measures it).

**Also owns:** `src/core/input/bindings.ts` (actions and default bindings).

| | |
|---|---|
| Emits | `player:spawned`, `player:attack`, `player:dash`, `player:dash-ended`, `player:interact`, `player:cast` |
| Consumes | `run:started` (make controllable), `room:entered` (teleport to `spawn`), `magic:changed` (`HeirMods`), `cinematic:started` / `cinematic:ended` (hold still; kneel when the id ends `:kneel`) |
| Writes | `ctx.entities.player` (the `PlayerHandle`), the `player` damageable, one Rapier capsule collider (`Layer.player`) |
| Reads | `ctx.input`, `ctx.camera` (mouse aim only), `ctx.entities.interactables`, `kingdom.items` |

## Verbs

| Verb | Behaviour |
|---|---|
| Move | Snappy: about 40 ms to most of run speed (7 m/s), same to stop. A little step bounce in the visual. |
| Dash | Instant, about 3.4 m in 0.16 s along the stick (or facing), exits at run speed, 0.12 s cooldown. Passes through breakables and enemies; stopped by static walls. Cancels attack recovery. |
| Attack | Three-hit combo inside 0.45 s, the third bigger. Short lunge, movement slowed while recovering. With the mouse in use it aims at the pointer, else along the stick or facing. |
| Dash strike | Attack mid-dash: one big hit (radius 1.4, damage 2) that ends the dash. This is the dash-smash. |
| Smash | Attacking a breakable, or dashing through one. combat/ resolves dash contact itself while `PlayerHandle.dashing` is true (once per breakable per dash); player/ emits no attack for it. |
| Interact | Nearest enabled interactable within its radius. |
| Cinematics | Between `cinematic:started` and the matching `cinematic:ended` every input is ignored (no move, dash, attack or interact) and the heir stands still; the caller may `teleport` and set `facing`. An id ending `:kneel` eases the heir into a kneel for the shot. |

Dash and attack presses are buffered for 0.2 s, so a press slightly early still fires.

## Contract notes

- **`PlayerHandle.position` is the feet** (y = 0). Event payload positions use the body centre (y = 0.85).
- `PlayerHandle.dashing` is true for the dash's duration, including the step that ends it (when `player:dash-ended` is emitted), so combat/ sees the final step's contact. It goes false on the next step. combat/ uses it for dash contact and i-frames; world/ uses it to let a dash cross a gap (dash covers 3.4 m; onboarding gaps are 2 m). The heir has no gravity, so it never drops mid-dash.
- `PlayerHandle.facing` may be set by others (tests, cutscenes); the controller reads it each step.
- Attacks are requests: `player:attack` carries a hit circle; combat/ decides what was hit. There is no attack kind in the payload: combo hits and dash strikes are both `player:attack`.
- Collision: walking is blocked by `Layer.static`, `Layer.enemy` and `Layer.breakable` colliders; dashing only by `Layer.static`. `Layer.debris` never blocks the heir.
- **Family items** arrive as `HeirMods` on `magic:changed` (magic/ emits it on `run:started` and after every grant). `attackDamage` adds to every swing; `smashRadius` and `smashDamage` scale the combo finisher and dash strike, with a matching bigger swing arc (the founder's gauntlets: 1.5x radius, +1 damage); `dashDistance` lengthens the dash at the same speed.
- **Cast** (Q, V, middle click, LB): with `mods.spell` set, emits `player:cast` aimed like an attack (mouse, then stick, then facing). It's a request; magic/ owns the cooldown and the bolt.
- `PlayerHandle.controllable` is false while dead; combat/ calls the player damageable's `onDeath`. The body tips over; `run:started` restores it.
- Visual nodes: the root `heir` group sits at the simulated position; `heir-rig` beneath it carries interpolation, bounce, squash and the swing arc. juice/ can attach to either.

## Tuning and debug

Feel constants live in `tuning.ts`. While playing: `__game.do('tunePlayer', { dashSpeed: 24 })`; read them with `__game.playerTuning`. `__game.player` shows `dashing`, `combo`, `recovery`, `facing`, `velocity` and `interactTarget` (useful for hud/'s interact prompt).

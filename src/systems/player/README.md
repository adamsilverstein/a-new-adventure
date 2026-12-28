# player/ - owner #2

The heir controller: move, dash, attack, smash, interact. Input feel target: under 50 ms input to visible response (`e2e/player.spec.ts` measures it).

**Also owns:** `src/core/input/bindings.ts` (actions and default bindings).

| | |
|---|---|
| Emits | `player:spawned`, `player:attack`, `player:dash`, `player:dash-ended`, `player:interact`, `player:cast` |
| Consumes | `run:started` (make controllable, build this generation's heir from `kingdom.heir.look`), `room:entered` (teleport to `spawn`), `magic:changed` (`HeirMods`), `spell:cast` (cast pose), `cinematic:started` / `cinematic:ended` (hold still; kneel when the id ends `:kneel`), `generation:started` / `intro:finished` / `run:continue` (no input while a generation card is up, #479) |
| Writes | `ctx.entities.player` (the `PlayerHandle`), the `player` damageable, one Rapier capsule collider (`Layer.player`) |
| Reads | `ctx.input`, `ctx.camera` (mouse aim only), `ctx.entities.interactables`, `kingdom.items`, `kingdom.heir.look`, `ctx.time.inHitStop` |

## Verbs

| Verb | Behaviour |
|---|---|
| Move | Snappy: about 40 ms to most of run speed (7 m/s), same to stop. A little step bounce in the visual. |
| Stride | After 1.5 s of steady running, or 0.8 s where no enemy is left, the heir builds to 8.75 m/s over 0.4 s (`stride.ts`, #640), only in a room the family knew before this heir, unchanged since, or one this heir has been in and left (#752; a reload forgets those). It ends within 0.1 s once anything wakes (`Entities.foesAwake`), a guardian is met, a surprise is warned of (until it is over) or `Entities.hurried` is set, and at once on a dash, swing, cast or blow. Dashes, lunges and gaps are as ever. `PlayerHandle.stride` (0 to 1) lets camera/ look further ahead and world/ part more grass and kick up a little dust. With reduced motion only the speed changes. |
| Dash | Instant, about 3.4 m in 0.16 s along the stick (or facing), exits at run speed, 0.12 s cooldown. Passes through breakables and enemies; stopped by static walls. Cancels attack recovery. |
| Attack | Three-hit combo inside 0.45 s, the third bigger. Short lunge, movement slowed while recovering. A click aims at the pointer. A key attack aims there only if the mouse moved in play in the last 2 s and no move key was pressed since (moves made in a menu or on a card don't count); otherwise it goes along the stick, the walk or facing (#211). |
| Attack, held | One swing every 0.6 s (`hold.ts`), always the combo's first, so pressing in rhythm stays stronger. It starts from a press the heir acts on, not from a button still down from a menu, a card or Continue. It ends when the button is let go, the heir is hit, dashes, changes room or loses control, and then needs a new press. A held swing carries no `pressGap`, so enemies never answer it as mashing (#645). |
| Dash strike | Attack mid-dash: one big hit (radius 1.4, damage 2) that ends the dash. This is the dash-smash. |
| Smash | Attacking a breakable, or dashing through one. combat/ resolves dash contact itself while `PlayerHandle.dashing` is true (once per breakable per dash); player/ emits no attack for it. |
| Interact | Nearest enabled interactable within its radius. |
| Generation card | Between `generation:started` and `intro:finished` (or `run:continue`) every input is ignored, as for a cinematic, so nothing pressed on the card acts unseen behind it (#479). Never with `?skipIntro=1`, which has no card. |
| Cinematics | Between `cinematic:started` and the matching `cinematic:ended` every input is ignored (no move, dash, attack or interact) and the heir stands still; the caller may `teleport` and set `facing`. An id ending `:kneel` eases the heir into a kneel for the shot. |

Dash and attack presses are buffered for 0.2 s, so a press slightly early still fires.

## Contract notes

- **`PlayerHandle.position` is the feet** (y = 0). Event payload positions use the body centre (y = 0.85).
- `PlayerHandle.dashing` is true for the dash's duration, including the step that ends it (when `player:dash-ended` is emitted), so combat/ sees the final step's contact. It goes false on the next step. combat/ uses it for dash contact and i-frames; world/ uses it to let a dash cross a gap (dash covers 3.4 m; onboarding gaps are 2 m). The heir has no gravity, so it never drops mid-dash.
- `PlayerHandle.lift` draws the heir above or below the floor they stand on (ebb/: a dry river bed, a wave). Drawing only: `position.y` stays 0.
- `PlayerHandle.facing` may be set by others (tests, cutscenes); the controller reads it each step.
- Attacks are requests: `player:attack` carries a hit circle; combat/ decides what was hit. Combo hits and dash strikes are both `player:attack`; a dash strike carries `dashStrike: true`, which is what breaks a tank's armour (#570).
- Collision: walking is blocked by `Layer.static`, `Layer.enemy` and `Layer.breakable` colliders; dashing only by `Layer.static`. `Layer.debris` never blocks the heir.
- **Family items** arrive as `HeirMods` on `magic:changed` (magic/ emits it on `run:started` and after every grant). `attackDamage` adds to every swing; `smashRadius` and `smashDamage` scale the combo finisher and dash strike, with a matching bigger swing arc (the founder's gauntlets: 1.5x radius, +1 damage); `dashDistance` lengthens the dash at the same speed. Each point of `smashDamage` also adds 15% knockback to those two (`smashKnockback`), so the bridge iron hits heavier. `dashCharges` (the kingfisher feather) gives a second dash: `dashChargeCount(mods)` from core says how many, and a spare one skips the cooldown, so two dashes chain with no gap (wider dash gaps). The cooldown then recharges every dash at once, shortened by `dashRechargeScale(mods)`. `PlayerHandle.dashCharges` and `__game.player.dashCharges` are `{ left, max }`; hud/ draws the handle's (#286).
- **Cast** (Q, V, middle click, LB): with `mods.spell` set, emits `player:cast` aimed like an attack (mouse, then stick, then facing). It's a request; magic/ owns the cooldown and the bolt.
- `PlayerHandle.controllable` is false while dead; combat/ calls the player damageable's `onDeath`. The body tips over, clear of walls, foes, water and holes (`fall-way.ts`, #661); an heir struck down in shallows is thrown up to 3 m to the bank as they fall. All but the sword lies dry, a hand from the edge where there is room. `run:started` restores it. Whoever moves a fallen heir calls `PlayerHandle.lieDown()`, so they lie clear of what is around them there.
- Visual nodes: the root `heir` group sits at the simulated position; `heir-rig` beneath it carries interpolation; `heir-over` is the heir drawn again after juice/'s marks while blows land, so a star never hides them, and once they have fallen, lifted over what felled them. Only its own material is lifted: the shield's is shared with the room; `heir-hidden` and its two lines, pale and dark ([`hidden.ts`](hidden.ts)), are the heir's outline, drawn only where a guardian stands in front of them (`PlayerHandle.behindFigure`, `@art/through`, #819); `heir-turn` carries facing, squash, lean and the fall, and holds `heir-upright`, the swing arc (`heir-swing`) and the dash's speed lines (`heir-streak`). `heir-rig` also holds the finisher's ground marks (`heir-slam`) and the dash's silhouettes (`heir-ghosts`, [`ghosts.ts`](ghosts.ts)). `heir-upright` rolls the art heir (`heir-young`, `heir-adult` or `heir-old`, one skinned mesh) so it stands upright on screen at the sides of the view (`upright.ts`, #208); the arc and streak stay flat. juice/ can attach to `heir` or `heir-rig`.

## The heir on screen (#59)

`visual.ts` draws src/art's parametric heir (`buildHeir`, #51) for `kingdom.heir.look`, rebuilt on `run:started` only when the look changed. A save without a look gets `lookFor(seed, generation, 'young')`; generation/ normally writes one first. The collider is unchanged: the art heir (1.48-1.73 m) is a little shorter than the old capsule. `HEIR_SCALE` (1.15, chosen by Adam so the heir reads at the game camera) resizes it on screen only.

| Motor state | Clip |
|---|---|
| Still / moving | `idle` and `walk` blended by ground speed; the walk's rate follows speed over the heir's stride (leg length), so each age keeps its gait. A small forward lean at run speed |
| Dash | `dash`, starting past its wind-up so the lunge shows on the first frame; recovers when the dash ends |
| Combo swing | `attack`, `backhand`, then `slam`; a dash strike is `thrust`. A swing hits on the step it is pressed, so each starts at contact and the weight is in the follow-through. The arcs (`src/art/strokes.ts`) step through drawn frames at 30 a second and end before the next swing can start |
| Switching | A one-shot that interrupts another (dash into a swing, the next combo hit) crossfades over 0.08 s, so poses don't pop |
| Hit-stop | Every clip holds its pose (`ctx.time.inHitStop`), a swing its contact pose with no fade in; the arc holds its full sweep; squash keeps running in real time |
| Kneel | `visual.kneeling = true` holds the heir on one knee until set false (#70 sets it for a cinematic whose id ends `:kneel`); `visual.kneel()` kneels for about a second |
| At the oars | `visual.rowing = true` sits the heir down to row, sword and shield put away, until set false (a cinematic whose id ends `:row`, #724). `src/art/heir/stroke.ts` has the stroke that their hands and the boat's oars both follow |
| Blow turned by the family shield | No flash: the heir turns to the blow and braces behind the shield (`guard`). The last blow splits it, and it goes when the hit pause ends |
| Hit / death | A short flash on the heir's own material copy and the `hurt` stagger; at death the body tips forward and lies still until `run:started` |

`HeirVisual.onCast(dir)` plays the attack sweep without the arc, for magic/'s Cast (#64).

## Tuning and debug

Feel constants live in `tuning.ts`. While playing: `__game.do('tunePlayer', { dashSpeed: 24 })`; read them with `__game.playerTuning`. `__game.player` shows `dashing`, `combo`, `recovery`, `facing`, `velocity` and `interactTarget` (useful for hud/'s interact prompt). `__game.heirVisual` shows the heir's `clip`, the last one-shots `played`, `name`, `height`, `triangles` and `look`; `__game.do('heirKneel')` plays the kneel.

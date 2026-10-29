# settings/ - owner #8

Pause menu and accessibility UI: remapping (pad and keyboard), colour-safe toggle, text scaling, damage-taken and game-speed sliders. The store is core's `ctx.settings`; this folder is UI only.

| | |
|---|---|
| Emits | `game:paused`, `game:resumed` (via the `pause` action) |
| Consumes | `settings:changed` |
| Writes | `ctx.settings.set(patch)` (persists and emits `settings:changed`) |
| Reads | `ACTIONS` and `Bindings` from `@core/input/bindings` |

Notes
- Core already applies `gameSpeed` to time scale, `bindings` to input, `textScale` and `colourSafe` to the DOM. combat/ applies `damageTaken`.
- Debug: `__game.do('setSettings', { gameSpeed: 0.5 })`.

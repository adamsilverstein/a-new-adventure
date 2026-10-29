# settings/ - owner #8

The pause menu and accessibility UI. The store is core's `ctx.settings` (persisted and sanitised there); this folder is UI only.

| | |
|---|---|
| Emits | `game:paused`, `game:resumed` |
| Consumes | `settings:changed` |
| Writes | `ctx.settings.set(patch)`, `ctx.time.speed` (0 while paused) |
| Reads | `ACTIONS`, `DEFAULT_BINDINGS` from `@core/input/bindings`, `ctx.input.held('pause')`, `navigator.getGamepads()` |

## Pausing

- The `pause` action (Esc, P, Start by default) opens a native modal `<dialog>`. Esc always opens and closes it, even if remapped away from pause.
- Paused = `ctx.time.speed = 0`: fixed steps stop, `frame()` keeps running. Core resets the speed from `gameSpeed` on `settings:changed`; this system re-zeroes it after (it is first in the list, but core subscribes earlier).
- On resume, input latches are cleared so a menu press (Space on a switch, A on a button) never reaches the heir, and the press that closed the menu must be released before pause can reopen it.

## Settings

Game speed (25-150%), damage taken (0-200%), text size (75-200%), colour-safe palette, screen shake on/off plus strength, controller rumble, volume, and remapping. Every change saves at once.

## Remapping

Per device, each action lists its inputs as buttons (activate one to remove it) plus Add, which captures the next key, mouse button or pad button. Rules ([`remap.ts`](remap.ts), unit-tested):
- An input belongs to one action. Binding one that another action uses moves it, unless it is that action's only input, which is refused with a message.
- An action's last input cannot be removed.
- Esc cancels a capture, as does 6 s with no input.

## Gamepad navigation

Fixed menu buttons, independent of game bindings ([`padnav.ts`](padnav.ts)): d-pad or left stick moves focus (held directions repeat), left/right adjusts a focused slider, A activates, B and Start close.

Debug: `__game.paused`, `__game.do('openMenu')`, `__game.do('closeMenu')`, `__game.do('setSettings', { gameSpeed: 0.5 })`.

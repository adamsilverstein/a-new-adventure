# settings/ - owner #8

The pause menu and accessibility UI. The store is core's `ctx.settings` (persisted and sanitised there); this folder is UI only.

| | |
|---|---|
| Emits | `game:paused`, `game:resumed`, `telemetry:export` (Playtest buttons) |
| Consumes | `settings:changed` |
| Writes | `ctx.settings.set(patch)`, `ctx.time.speed` (0 while paused), `ctx.kingdom.reset()` (New kingdom, then a page reload) |
| Reads | `ACTIONS`, `DEFAULT_BINDINGS` from `@core/input/bindings`, `ctx.input.held('pause')`, `navigator.getGamepads()` |

## Pausing

- The `pause` action (Esc, P, Start by default) opens a native modal `<dialog>`. Esc always opens and closes it, even if remapped away from pause.
- Paused = `ctx.time.speed = 0`: fixed steps stop, `frame()` keeps running. Core resets the speed from `gameSpeed` on `settings:changed`; this system re-zeroes it after (it is first in the list, but core subscribes earlier).
- Closing the menu does not resume at once: simulation stays frozen until every non-movement action is released, then input latches are cleared and `game:resumed` fires. Enter clicks Resume on keydown and A, B and Start close from the pad, and all of them are game bindings, so this keeps the closing press (and anything pressed in the menu) away from the heir. `__game.paused` stays true until then.
- The context menu is suppressed while the menu is open, so binding right click works.

## Settings

Game speed (25-150%), damage taken (0-200%), text size (75-200%), colour-safe palette, screen shake on/off plus strength, controller rumble, volume, and remapping. Every change saves at once.

## Remapping

Per device, each action lists its inputs as buttons (activate one to remove it) plus Add, which captures the next key, mouse button or pad button. Rules ([`remap.ts`](remap.ts), unit-tested):
- An input belongs to one action. Binding one that another action uses moves it, unless it is that action's only input, which is refused with a message.
- An action's last input cannot be removed.
- Esc cancels a capture, as does 6 s with no input.

## Playtest

Export telemetry and Copy telemetry emit `telemetry:export` with `format: 'download' | 'clipboard'`; telemetry/ does the rest.

## New kingdom

The last section, in every build (#18). It shows the generation, heir and bank, and a New kingdom button. Pressing it swaps the button for a warning with Keep this kingdom (where New kingdom was, and focused) and Erase and start over. Erase ignores presses for 0.5 s after the question appears, so a double click, double Enter or double A can't reach it. Keep, B and closing the menu all cancel. Erase calls `kingdom.reset()` with a new seed and reloads the page, which boots a fresh generation 1; settings are a separate key and stay. The flow is [`reset.ts`](reset.ts), DOM-free and unit-tested. No browser `confirm()`.

## Gamepad navigation

Fixed menu buttons, independent of game bindings ([`padnav.ts`](padnav.ts)): d-pad or left stick moves focus (held directions repeat), left/right adjusts a focused slider, A activates, B steps out of the New kingdom question or closes, Start closes. While the pad drives focus the dialog has `data-input="pad"`, which shows the focus ring on `:focus` too (Chrome may not match `:focus-visible` for programmatic focus after a mouse click).

Debug: `__game.paused`, `__game.do('openMenu')`, `__game.do('closeMenu')`, `__game.do('setSettings', { gameSpeed: 0.5 })`.

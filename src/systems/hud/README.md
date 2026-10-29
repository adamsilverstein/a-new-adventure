# hud/ - owner #8

DOM overlay: hearts (fractional, drawn to the quarter), the carried pouch, the bank, generation and heir, the generation card, the death veil, and the inheritance note and item. Text through `t()`; keys registered in [`strings.ts`](strings.ts). Pure maths in [`model.ts`](model.ts).

| | |
|---|---|
| Emits | `intro:finished`, `run:continue` |
| Consumes | `generation:started`, `run:ended`, `run:started`, `player:died`, `relic:dropped`, `player:damaged`, `player:healed`, `loot:banked`, `note:shown`, `item:granted`, `game:paused`, `game:resumed` |
| Writes | its own children of `ctx.overlay` |
| Reads | `ctx.entities.player`, `ctx.entities.interactables`, `ctx.camera` (to place the interact prompt), `ctx.input.device`, `ctx.settings.bindings`, `ctx.run` (hearts, maxHearts, pouch), `ctx.kingdom` (bank, generation, heir), `ctx.settings.screenShake`, `ctx.input.held()` (skip the card), `ctx.options.skipIntro` |

## What it shows

| Element | Reads as |
|---|---|
| Hearts | Filled to an outline, clipped from the right, so half a heart is half. Last heart pulses in size. A lost heart flashes. |
| Pouch | A bag that grows with the coins (tiers at 1, 10, 30, 60). At 30+ coins, or any coins on one heart or less, it strains: dashed outline, wobble, dashed box round the count. |
| Bank | House icon and banked total; pops when it grows. |
| Generation | Crown, `Gen N`, heir name, top right. |
| Death veil | On `player:died`: "<heir> has fallen" plus the relic's coins from `relic:dropped`. Held until `generation:started`. |
| Generation card | On `generation:started`: 2 s (a dash, attack or interact press skips after 0.5 s; directions don't count, so moving while mashing attack still skips), then `intro:finished`. With generation/'s 2 s delay, death to the prompt is about 4 s. |
| Continue prompt | After a death handoff's card (generation:started that follows run:ended), a focused "Continue as <heir>" button (play triangle, gold) on the veil. Never on the first run or after a reload: generation/ starts those itself on game:ready. Confirm with a click, Enter or Space on the button, or any dash, attack or interact press (pad A, X, Y, B by default; Start stays with the pause menu). The veil drops at once, but `run:continue` (`{ generation }`) is emitted only once every confirm action is released, after clearing input latches, so the press never reaches the heir. generation/ answers with `run:started`. `?skipIntro=1` emits `intro:finished` on `generation:started` and, after a death, `run:continue` on the next frame, with no card or prompt. |
| Interact prompt | A wordless key cap (square for keys, round for pad buttons) floating over the nearest enabled interactable in reach, picked the same way player/ picks its target. The glyph is the current interact binding for the active device, so it follows remaps. Hidden while the heir isn't controllable or the veil is up. Its verb (`t(prompt)`, e.g. Open, Bank) is screen-reader-only text, and it's announced once per new target. |
| Inheritance | `item:granted` shows a star toast for 4 s (name from `t('item.<id>')`, else the id prettified). `note:shown` shows the note on parchment (`#hud-note`) for at least 7 s. |

Timers run on real time and stop while the menu is open. The card counts at most 0.1 s per frame, so a hitch on boot or death can't skip it unseen. Debug `__game.hud.cardsShown` counts cards shown, for tests that can't rely on catching the card on screen.

## Accessibility

- Everything is sized in `em`, so the text-scale setting scales the whole HUD.
- State reads by shape, size and value, never hue alone. Colour-safe mode (`data-colour-safe="true"` on `<html>`) also swaps the heart and risk colours away from red and green.
- Hearts, pouch, bank and generation carry `role="img"` labels; hits, deaths, banking, new heirs, items and notes are read through one polite live region (not every coin).
- `prefers-reduced-motion` stops the animations; the hearts' hit shake also follows the screen-shake setting.

Debug: `__game.hud` (`hearts`, `pouch`, `card`, `cardsShown`, `prompt`, `interact`, `death`, `note`, `item`).

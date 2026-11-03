# hud/ - owner #8, M2 #73

DOM overlay: hearts (fractional, drawn to the quarter), the carried pouch, the bank, generation and heir, the generation card, the death veil, and the inheritance note and item. M2 (#73) adds story barks and the chronicle line, the spell glyph and its cooldown, item stacks, part hearts and the guardian's health bar and yield. Text through `t()`; keys registered in [`strings.ts`](strings.ts). Pure maths in [`model.ts`](model.ts).

| | |
|---|---|
| Emits | `intro:finished`, `run:continue` |
| Consumes | `generation:started`, `run:ended`, `run:started`, `player:died`, `relic:dropped`, `player:damaged`, `player:healed`, `loot:banked`, `note:shown`, `item:granted` (with `stack`), `game:paused`, `game:resumed`, `bark:show`, `room:exited`, `magic:changed`, `spell:cast`, `player:cast`, `guardian:encountered`, `guardian:yielded`, `guardian:resolved` |
| Writes | its own children of `ctx.overlay` |
| Reads | `ctx.entities.player`, `ctx.entities.interactables`, `ctx.camera` (to place the interact prompt), `ctx.input.device`, `ctx.settings.bindings`, `ctx.run` (hearts, maxHearts, pouch), `ctx.kingdom` (bank, generation, heir), `ctx.settings.screenShake`, `ctx.input.held()` (skip the card), `ctx.options.skipIntro`, `ctx.time.elapsed` (spell cooldown), `ctx.entities.damageables` (the guardian's health) |

## What it shows

| Element | Reads as |
|---|---|
| Hearts | `ctx.run.maxHearts` is 3 plus `HeirMods.maxHearts` (combat/ applies it; refreshed every frame, so `player:healed` from a mid-run acorn shows at once). Filled to an outline, clipped from the right, so half a heart is half. Fractional max hearts (heartwood acorns) draw a last container clipped to its share with a dashed outline. Last heart pulses in size. A lost heart flashes. |
| Pouch | A bag that grows with the coins (tiers at 1, 10, 30, 60). At 30+ coins, or any coins on one heart or less, it strains: dashed outline, wobble, dashed box round the count. |
| Bank | House icon and banked total; pops when it grows. |
| Generation | Crown, `Gen N`, heir name, top right. |
| Death veil | On `player:died`: "<heir> has fallen" plus the relic's coins from `relic:dropped`. Held until `generation:started`. |
| Generation card | On `generation:started`: 2 s (a dash, attack or interact press skips after 0.5 s; directions don't count, so moving while mashing attack still skips), then `intro:finished`. With generation/'s 2 s delay, death to the prompt is about 4 s. |
| Continue prompt | After a death handoff's card (generation:started that follows run:ended), a focused "Continue as <heir>" button (play triangle, gold) on the veil. Never on the first run or after a reload: generation/ starts those itself on game:ready. Confirm with a click, Enter or Space on the button, or any dash, attack or interact press (pad A, X, Y, B by default; Start stays with the pause menu). The veil drops at once, but `run:continue` (`{ generation }`) is emitted only once every confirm action is released, after clearing input latches, so the press never reaches the heir. generation/ answers with `run:started`. `?skipIntro=1` emits `intro:finished` on `generation:started` and, after a death, `run:continue` on the next frame, with no card or prompt. |
| Interact prompt | A wordless key cap (square for keys, round for pad buttons) floating over the nearest enabled interactable in reach, picked the same way player/ picks its target. The glyph is the current interact binding for the active device, so it follows remaps. Hidden while the heir isn't controllable or the veil is up. Its verb (`t(prompt)`, e.g. Open, Bank coins) is screen-reader-only text unless the target is `labelled` (the bank, #211), and it's announced once per new target. |
| Teach ([`teach.ts`](teach.ts)) | #211. On the first `run:started` of generation 1, a panel above the toasts lists move, attack, dash and use with the key caps for the active device (round for pad), from the live bindings; the keyboard attack line adds Click, since a click aims. Each line dims and strikes through once tried, and the panel goes 1.5 s after all four, after 20 s of unpaused play with the veil down, or on death. The first `item:granted` that finds the heir holding a spell shows one line instead: "Ember found. Press Q to cast it." for 6 s. Each shows once per page load. |
| Inheritance | `item:granted` shows a star toast for 4 s (name from `t('item.<id>')`, else the id prettified, plus ` x<stack>` from the second copy; `stack`, else the count in the latest `magic:changed.stacks`, since generation/'s inherited-chest grant carries none). `note:shown` shows the note on parchment (`#hud-note`) for at least 7 s. |
| Barks ([`barks.ts`](barks.ts)) | `bark:show` on the `bark` channel: a parchment bubble with the speaker's name and a tail, kept over its world `position` and below the top HUD, raised over the interact key cap when that is up. A line with no `speaker` (place lines, which story/ positions at the room spawn) or no `position` is a dashed, italic caption at the top of the toast column, so it stacks above the item toast and the ancestor note instead of covering them (#142); alone it sits 6em up. At most three; the same speaker replaces their last line. Real-time `durationMs`, fading out at the end. Cleared on `room:exited` and a new generation. Bubble sizes are measured once and again after a text-scale change. Every line also goes to the live region. |
| Chronicle | `bark:show` on the `chronicle` channel. story/ sends it just before `generation:started` reaches hud/, so it is held for the card, which then lasts 3.5 s instead of 2. It stays under the Continue prompt and goes with it. With `?skipIntro=1` it shows as a caption. |
| Spell ([`spell.ts`](spell.ts)) | Bottom right once `magic:changed` carries `mods.spell`: the spell's glyph (ember is a flame), the Cast key, and a ring. `spell:cast` dims and shrinks the glyph and refills the ring over `cooldownMs` of game time; it pops when ready, and a new generation starts it ready. A `player:cast` with no `spell:cast` answering it (magic/ refused) shakes it. |
| Guardian ([`guardian.ts`](guardian.ts)) | `guardian:encountered` (not `friendly`) shows its name and a health bar, top centre, notched at 20%. Health comes from guardian/'s damageable `<roomId>:<guardianId>`, and holds while it has none (the first 0.8 s of the kneel). The name is `t('guardian.<form>')` (registered by guardian/), the form being that damageable's subkind. No bar for a `friendly` guardian. `guardian:yielded` turns the bar hatched in a dashed frame and shows a kneeling head, "Walk away to spare" (framed, with a leave arrow) and "Strike to slay" (a blade). `guardian:resolved` shows the outcome for 2.5 s, even across the room exit that spares it. |

Timers run on real time and stop while the menu is open. A lone long frame counts at most 0.1 s of card, so a hitch on boot or death can't skip it unseen; once frames stay slow (under 10 fps) they count in full, so a slow machine still sees the card for its real length (#169). Debug `__game.hud.cardsShown` counts cards shown, for tests that can't rely on catching the card on screen.

## Accessibility

- Everything is sized in `em`, so the text-scale setting scales the whole HUD.
- State reads by shape, size and value, never hue alone. Colour-safe mode (`data-colour-safe="true"` on `<html>`) also swaps the heart and risk colours away from red and green.
- Hearts, pouch, bank and generation carry `role="img"` labels; hits, deaths, banking, new heirs, items and notes are read through one polite live region (not every coin).
- `prefers-reduced-motion` stops the animations; the hearts' hit shake also follows the screen-shake setting.

Debug: `__game.hud` (`hearts`, `pouch`, `card`, `cardsShown`, `prompt`, `interact`, `death`, `note`, `item`, `barks`, `chronicle`, `spell`, `guardian`, `teach`).

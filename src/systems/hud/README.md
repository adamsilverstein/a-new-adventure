# hud/ - owner #8

DOM overlay: hearts, a pouch that visibly fills, generation number, the 3 s generation card ("Generation 1: Aldric, son of no one"). Text through `t()` from `@core/strings`; register keys with `registerStrings()`.

| | |
|---|---|
| Emits | `intro:finished` |
| Consumes | `generation:started`, `player:damaged`, `loot:picked`, `loot:banked`, `note:shown`, `settings:changed` |
| Writes | its own children of `ctx.overlay` |
| Reads | `ctx.run` (hearts, pouch), `ctx.kingdom` (generation, heir), `ctx.options.skipIntro` |

Notes
- Text scale is the `--text-scale` CSS variable on `#overlay`; size text in `em`.
- Colour-safe mode sets `data-colour-safe="true"` on `<html>`; never rely on hue alone.

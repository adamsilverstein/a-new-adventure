# src/systems/title/ - owner #580

The title screen: the game's name over a painted dusk, with the family walking a ridge towards the castle. The living heir leads, and up to five ancestors follow, newest first, fading towards silhouette. A new player sees one heir, the line grows by one each generation until there are six, and then it stays at six. They walk closer together in a narrow window, so all six always show whole.

It comes up on every normal load. `?skipIntro=1` skips it along with the generation card, and `?title=0` skips it alone.

```mermaid
sequenceDiagram
    core->>generation: game:ready
    generation->>generation: hand the save over, then wait
    core->>title: game:ready
    title->>title: read the save, show the title
    title->>core: title:closed (simulation starts)
    title->>generation: title:closed (card, first run)
```

| File | What |
|---|---|
| `index.ts` | The page, the keyboard and pad, and the start |
| `model.ts` | Pure: who walks, what the buttons and lines say, what each key does |
| `scene.ts` | The Three.js scene. Loaded with `@art/look` after the page is up, so neither is in the first load |
| `tall.ts` | What only a window taller than it is wide shows: the castle's crag, cloud banks, stars, a moon and birds |
| `title.css` | Layout. The colours, fonts and cloth are in `@art/ui` |

- **Starting.** Any key starts, except Tab, the arrows, Escape, modifiers, shortcuts and function keys. So does any pad button but A (presses the focused button), B and the d-pad. The press is dropped before play starts, so the heir doesn't act on it.
- **New kingdom** is only there for a family with something to lose. It asks in the band, with Keep focused, and uses `@core/reset` as the pause menu does, including its half second before Erase works. A held Enter presses a button once.
- **Settings** sends `menu:request`, and settings/ opens the pause menu over the title.
- **Reloading on the title** loses nothing: generation/ keeps a handoff it hasn't told yet in the save.
- **The quality step** (`@core/quality`) doesn't count the title's frames, so the first room still gets its time to settle.
- **No picture yet, or no WebGL:** `title.css` paints a plain dusk sky, and every button works.
- **A tall window** lowers the family to its foot, lifts the castle onto a crag and fills the sky above. Wider windows are untouched by it. A phone or tablet held upright never shows it: the turn-your-device card is over the title.
- **Reduced motion:** one still frame.
- The lettering is `src/art/ui/logo.png`, made by `node art-spike/scripts/logo.mjs`.

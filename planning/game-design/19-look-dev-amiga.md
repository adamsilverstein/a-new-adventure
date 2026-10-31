# 19 Look-dev: Defender of the Crown's pixel look in 3D

*Spike for [#168](https://github.com/adamsilverstein/a-new-adventure/issues/168), from Adam's note: he likes the high-quality pixel art of the Amiga's* Defender of the Crown *(Cinemaware, 1986, art by Jim Sachs) and wants to see it brought into the modern era in 3D or 2.5D. Exploration only. Everything here sits behind `?look=amiga`, which release builds ignore, so the game on itch is unchanged. Nothing merges before the stranger playtest (#34). Follows [16-art-readability.md](16-art-readability.md) (#21). Stills from `npm run art:lookdev` (headless, muted, 1280x720): [docs/pr-media/168](../../docs/pr-media/168/).*

## What was built

```mermaid
flowchart LR
    S[3D scene] -->|render at 320-480 px wide| T[Low-res target, linear colour + depth]
    T --> Q["Quantize pass (low res):<br/>tone map like the game, 4x4 Bayer dither,<br/>nearest colour in a 12-bit palette,<br/>1 px dark outline at depth steps"]
    Q --> U[Nearest-neighbour upscale to the canvas]
    C{cinematic or<br/>generation card?} -->|yes| P[Painted look: 480 wide,<br/>warm 64-colour palette, more exposure]
    C -->|card| R[Painted portrait stage:<br/>the new heir, a dusk sky, the family castle]
```

- **`src/art/look/`**
  - `palettes.ts`: three hand-built palettes. Every colour is 12-bit, the Amiga OCS/ECS limit of 4 bits a channel. They are a 32-colour play palette, a 64-colour version of it, and a 64-colour painted palette, long on skin, gold, crimson and dusk sky for the cinematic screens. All picked by hand for this game's scenes; nothing is sampled from any shipped game.
  - `pixel-look.ts`: the post-process, two low-res passes and one blit.
  - `portrait.ts`: the painted portrait stage.
- **`src/core/look.ts`** wires it in when the flag is set. Play uses the play look. Camera cinematics (the chest) and the generation card switch to the painted look, and the card shows a painted portrait of the new heir instead of the dimmed game frame. `__game.do('setLook', {...})` changes width, palette, dither and outline live.

## Before and after

Left is the shipped look; right is `?look=amiga` (400 px wide, 32 colours, outline).

**Village** (the #21 solo frame):
![Village](../../docs/pr-media/168/pair-village.png)

**Forest room** (forest-edge):
![Forest](../../docs/pr-media/168/pair-forest.png)

**A fight** (the swarm in swarm-hive):
![Fight](../../docs/pr-media/168/pair-fight.png)

**The grandfather's chest, 2000 ms into the opening** (#165's capsule moment, at the game's own close-up camera), in the painted look:
![Chest](../../docs/pr-media/168/pair-chest.png)

**The generation card**, which on the right becomes a painted portrait screen:
![Card](../../docs/pr-media/168/pair-card.png)

Resolution and palette, village, cropped round the heir (1:1):
![Matrix](../../docs/pr-media/168/matrix-village-crop.png)

The heir up close (each 80 px of screen shown at 4x):
![Heir at 4x](../../docs/pr-media/168/heir-closeup-4x.png)

## What reads well, and what doesn't

**Reads well**
- **The painted moments are where Defender of the Crown lives.** The generation card as a waist-up portrait against a dusk sky and the family castle is the closest this spike gets to Jim Sachs's portrait and castle screens. The heir's face reads, the crimson sash and gold brooch hold, and the dithered sky does the gradient work dithering did on the Amiga. The chest close-up in the warm palette is richer than the shipped frame.
- **World props and terrain.** Pots, crates, trees and walls take the palette and outline well. The dithered grass and long shadows look hand-pixelled, not filtered.
- **Fights stay readable.** The swarm's red bodies, the telegraph ring and the heir's sword still pop.
- **Little measurable cost, on a desktop GPU.** On this machine (Apple M5, Metal, headless Chromium), rendering through the look took 1.5-3.5 ms against 2.6-3.6 ms for the shipped render, across two capture runs. Scene by scene it was within about 1 ms either way: the village was 0.85 ms slower with the look (3.49 against 2.64), and the forest, fight and chest were faster. The low-res scene render shades far fewer pixels, which pays for the two small passes, and frames stay at the 16.7 ms vsync cap. The look adds no frames of delay, so input-to-pixel latency is unchanged. **Untested on low-end or mobile GPUs**, where the extra render-target switches may matter more. Numbers are in [timings.json](../../docs/pr-media/168/timings.json). The look's code loads only behind the flag (a dynamic `import()`), so release builds don't carry it.

**Reads badly**
- **The heir becomes a stick of outline.** At camera distance the heir is about 20 low-res pixels tall at 400 wide (68 px of 720). The 1 px outline eats the edges of the cape, sash and arms, so the heir reads as a black-outlined shape with a few colour pixels inside. The costume, which [16](16-art-readability.md) found carries the whole family read, loses most of its area.
- **Faces vanish.** #21's 13 px faces become about 4 low-res pixels at 400 wide and about 3 at 320. There is no face at all in play; the close-ups are the only place one survives.
- **The warm light goes cool.** The 32-colour play palette snaps the game's warm yellow-greens to cooler, darker greens, so the storybook warmth Adam chose (Q2) is muted. The palette needs a warmer green ramp before play could use it.
- **The ghost stays a pale blue smudge.** The palette keeps a pale ghost blue, so the grandfather still washes out in the chest scene. #21's F1 (keep his colours) matters even more here.
- **HUD and text stay crisp.** The DOM HUD and captions aren't pixelated, which clashes with a fully pixel world. A full adoption would need a pixel font and a pixel HUD.

## Recommendation

**Use the Defender of the Crown look for the painted moments, not for play.** Keep play in the shipped 3D look, where the costume, the age reads and the 13 px faces already work at the camera, as #21 showed. Put the pixel-painted treatment on the screens where DotC's feel actually lived: the generation card, the chest close-up, the family tree portraits, the death and handoff screens, and store art (the capsule, #165). Those are full-frame, slow and about faces, which is exactly what this pipeline does well and what play can't show.

## Options for Adam

| | Option | What you get | Cost and risk |
|---|---|---|---|
| **A (recommended)** | **Painted moments only** | Generation card as a painted portrait, the chest close-up and the family tree portraits in the 64-colour painted look; play unchanged | Small. The spike's portrait stage and painted pass move behind a setting instead of the flag. Needs #21's F1 (ghost colours) and F2 (faces to camera) to pay off. No playtest risk |
| B | **Full Amiga, tuned** | The whole game pixel: 480 wide, 64 colours, a warmer play palette, outline on world and props but **not** on the heir and enemies, a pixel HUD and font | Medium to large. Palette retune, a per-object outline mask, a HUD pass, and a fresh readability check of age and family at roughly 20 px. Changes what strangers see, so it waits until after #34 and needs its own playtest |
| C | **A hint of pixel** | Play at 640 wide with the palette and light dither but no outline: a hand-made texture with almost no loss of detail. Painted moments as in A | Small. Mostly a setting. It's subtle, so it may read as "slightly crunchy" rather than "Defender of the Crown" |

A and C combine: A for the moments, C as an optional "retro" toggle in settings.

## How this meets #21's findings

| #21 finding | Under the Amiga look |
|---|---|
| The family reads through costume colours | The palette keeps crimson and gold ramps, so the colours survive. But the outline takes area from the heir's thin costume shapes. Option B must not outline the heir |
| The ghost tint wipes the family colours | Unchanged, still a pale blue; F1 is still the fix and matters more |
| Faces are about 13 px in play | They drop to 3-4 px, so faces are gone in play. That strengthens the case for painted close-ups (A) |
| The chest clip needs its close-up | The painted look is at its best in that close-up, once F1 and F2 land |

## Trying it

`npm run dev`, then `/?look=amiga` (dev and e2e builds only). Live tweaks from the console: `__game.do('setLook', { width: 320, palette: 'amiga64', outline: false })`, and `__game.do('setLook', { ... }, 'painted')` for the cinematic look. `ART_GAME_PORT=5304 npm run art:lookdev` re-takes every still and the timings.

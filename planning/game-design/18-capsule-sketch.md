# 18 Steam capsule sketch (O10)

*Sketch for open item O10 ([#23](https://github.com/adamsilverstein/a-new-adventure/issues/23)): a capsule built from the grandfather's-chest moment, the five-second clip in [00-overview.md](00-overview.md) and D33 in [10-decision-log.md](10-decision-log.md). These are sketches to choose a direction, not final store art.*

## Sizes

From Steamworks, [Standard Store Assets](https://partner.steamgames.com/doc/store/assets/standard):

| Capsule | Size | Notes |
|---|---|---|
| Main capsule | 1232 x 706 | Front-page carousel |
| Header capsule | 920 x 430 | Smaller versions are generated from it |
| Small capsule | 462 x 174 | Steam also scales it to 184 x 69 and 120 x 45. "Small Capsule should contain readable logo, even at smallest size", with the logo nearly filling it |
| Vertical capsule | 748 x 896 | Seasonal sales only. Not sketched yet |

The same page says the logotype must read easily against the art, and no text beyond the title goes on a capsule.

## How the stills were made

**Re-render:** `npm run art:capsule` (default output `docs/pr-media/23`, or pass a folder) redoes the recommended stills and every capsule below in one go, headless and muted. Run it after the chest scene changes. The exploration passes (all times and framings) are not part of it.

All from the real game (the e2e build, `?seed=1`), headless Chromium with `--mute-audio`, no game code changed. Via `window.__game`, generation 1 walks into old-shrine and hides the blade, two `nextGeneration` calls make the grandchild, then the heir presses interact at the chest. The sim is stepped to a set number of ms into `OPEN_TIMING`, then frozen with `ctx.time.hitStop()` while rendering keeps going. A wrapper around `ctx.renderer.render` swaps the camera for each framing and grabs the canvas, so no HUD sits in the shot.

Times tried: 1900, 2000, 2700, 3500, 4100 and 4300 ms (grandfather placing the blade, grandfather fading, blade in the chest, heir lifting the glowing blade). Framings tried: the game's own push-in, low, close, wide, front, side, high and tight.

![Pass 1: rows are 1900, 2700, 3500, 4100 ms; columns are game, low, close, wide](../../docs/pr-media/23/stills-pass1.jpg)

![Pass 2: rows are 2000 and 4300 ms; columns are front, side, high, tight](../../docs/pr-media/23/stills-pass2.jpg)

What the passes showed:

- The game's push-in and the side views put the heir's back or the chest lid between the camera and the story.
- The wide view loses both figures. At capsule size they turn into specks.
- The front view at about 2000 ms is the only frame with the whole hook in it: the heir, the ghostly grandfather with the blade, and the crest-marked chest between them.
- The glow frame (4300 ms) is the payoff, but the grandfather has gone by then, so it reads as "someone found a sword", not "my grandfather left me this".

## Recommended still

**2000 ms, front framing** ([still](../../docs/pr-media/23/still-recommended-2000ms-front.jpg)): camera at chest + (0.6, 1.5, 3.4), looking at chest + (-0.3, 1.1, 0), 40 degree FOV. Two generations and one chest, warm figure left and cold figure right. For the main and header capsules the camera pulls back to chest + (1.0, 2.0, 4.8) so the canopy leaves room for the title.

![Main capsule, candidate A: grandfather](../../docs/pr-media/23/capsule-main-a-grandfather.png)

Candidate B is the glow frame with the same framing. Keep it for a store screenshot or the trailer's last beat.

![Main capsule, candidate B: glow](../../docs/pr-media/23/capsule-main-b-glow.png)

![Header capsule](../../docs/pr-media/23/capsule-header-a-grandfather.png)

## Small capsule and thumbnail readability

The small capsule drops the scene to a blurred, darkened backdrop and lets the title nearly fill it, as Steam asks. Below: the 462 x 174 sketch, then Steam's two scaled sizes blown up 4x.

![Small capsule](../../docs/pr-media/23/capsule-small-a.png)

![184 x 69 and 120 x 45, shown at 4x](../../docs/pr-media/23/small-thumbnails-4x.png)

Findings:

- **"ADVENTURE" reads at every size.** At 120 x 45 its capitals are about 11 px tall, and the dark stroke keeps them clear of the backdrop.
- **"A NEW" is the weak point at 120 x 45**, about 6 px tall. It is still legible, but only just. If it has to go smaller, set the title on one line or drop "A NEW" to a ribbon over "ADVENTURE".
- **The scene does not survive as a picture in the small capsule.** At 120 x 45 the ghost is a pale smudge and the chest a dark block, so it works as texture only. That is why the art stays behind the title rather than beside it.
- **In the main capsule the title still reads at about a fifth of full size (231 px wide)**, a stand-in for a phone screen or a shrunken carousel. The figures stay recognisable at that size; the crest does not.
- **The grandfather carries the image.** The pale blue figure is the highest-contrast object against the green and dark brown. Drop him and the frame looks like any low-poly forest.

## Palette

Sampled from the stills, plus the title ink:

| Role | Hex | Where |
|---|---|---|
| Canopy shadow | `#1E2A22` | The dark sky band behind the trees, where the title sits |
| Grass | `#355302` | Floor |
| Leaf | `#2E4401` | Canopy |
| Trunk / chest wood | `#574418` / `#2A2004` | Trees, chest body |
| Lid plum | `#3D131E` | Chest lid (the scene's code colour is `#4A2F5C`, lit darker) |
| Crest gold / red | `#8E6402` / `#711301` | The family crest on the chest |
| Heir coat | `#624412` | The warm figure |
| Grandfather | `#8FA8C3` | The cold figure: the one cool colour in the frame |
| Blade glow | `#C7A152` | Candidate B only |
| Title ink / stroke | `#F6DC9A` / `#1A120C` | Logotype, a bold system serif (Iowan Old Style, then Palatino, Georgia) |

The image is warm and green with one cold accent. Keep the grandfather as the only blue in the capsule, so the eye goes to him first.

## Open notes

- The clip text in 00-overview says "torchlit dungeon". The shipped room is a forest shrine. Either the clip text or the room changes before store art is final.
- The title is a stand-in system serif. Final art needs a real logotype, and the small capsule should be redone around it.
- The figures are the game's greybox heir rig. A capsule painted over this framing would carry far better than a raw render.
- Vertical capsule (748 x 896) and the library assets are not sketched yet.

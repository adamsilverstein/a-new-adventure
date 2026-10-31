# 16 Art readability: family, the chest close-up, and a comparable

*Answers [#21](https://github.com/adamsilverstein/a-new-adventure/issues/21) (O5 and O6 in [11-open-questions.md](11-open-questions.md)), checked in the shipped M2 build at the real game camera. Follows the art spike ([art-spike/REPORT.md](../../art-spike/REPORT.md)) and the M2 art library ([src/art/README.md](../../src/art/README.md)). Stills from `npm run art:family` (headless, muted, 1280x720, 1:1 pixels): [docs/pr-media/21](../../docs/pr-media/21/).*

## Short answers

| Question | Answer |
|---|---|
| Do the three ages read as one family at camera distance? | **Yes, through costume, not faces.** The crimson cape, sash, gold brooch and sword are on every heir and fill the frame from behind. Faces are about 13 px tall and carry nothing. Each age reads on its own: young by size, head and green tunic, adult by height and blue, old by the bald crown and hunch. |
| Does the grandfather's chest clip need a close-up? | **Yes, and it has one** (the camera pushes in to 3 m). But in that close-up **the resemblance still doesn't land**: the ghost washes out to pale blue, the present heir kneels with their back to the camera, and in the slice both of them are old. Three small fixes are below, not yet built. |
| Closest shipped visual comparable | **Tunic** (Isometricorp / Finji, 2022), with Death's Door and Hades as the runners-up. The heir contrast is Rogue Legacy 2. |

## 1. One family at camera distance

The game makes each generation's heir from `lookFor(seed, generation, ageFor(generation))`: generation 1 is young, 2 adult, 3 old. Below are one family's three heirs as the game builds them, on a village floor at the game camera (pitch 52°, 16.5 m, FOV 40, heir scale 1.15).

![One family's three generations at the game camera, 720p](../../docs/pr-media/21/lineup-generations-720.png)

The same heirs at 1:1 pixels (shown 3x), facing the camera and facing away:

![Front, 3x](../../docs/pr-media/21/lineup-generations-crop-3x.png)
![Back, 3x](../../docs/pr-media/21/lineup-generations-back-crop-3x.png)

| | Young (gen 1) | Adult (gen 2) | Old (gen 3) |
|---|---|---|---|
| On-screen height at 720p | 68 px | 85 px | 77 px |
| Head, crown to neck | about 13 px | about 12 px | about 20 px: the hunch tips the bald crown towards the camera, so more of the top of the head shows |
| What says "this age" | Short, big head, short cape, green tunic | Tallest, broad shoulders, long cape, blue tunic | Bald pink crown with a white ring, hunch, brown tunic |
| What says "this family" | Crimson cape, sash and collar, gold brooch, the sword | same | same |

In play you only ever see one heir. Here is each generation's real heir, as `nextGeneration` makes them, alone in the village (1:1, shown 3x):

![Generation 1, 2 and 3 heirs, each alone, 3x](../../docs/pr-media/21/solo-gen1-2-3-crop-3x.png)

**Verdict: the family read holds.** From behind, which is half of play, the cape is the biggest shape on screen and makes all three the same house. From the front, the sash, collar and brooch carry it. Young and adult, the art spike's weak spot, now read apart one at a time: the young heir is a head shorter, with a bigger head, a cape that stops at the waist and a bright green tunic. The old heir reads instantly. **Faces carry nothing at this distance.** The family nose is 2-3 px and eyes are single pixels, as the spike found. That is fine, because costume does the work.

Two side findings:

- **The same person at three ages** (generation 1 at young, adult and old, the clip's "same face, older") reads as one person ageing, through hair colour going white, the beard coming in, and the hunch. Only the hairline and nose stay the same, and those don't survive at this distance.

  ![One heir at three ages, 3x](../../docs/pr-media/21/lineup-one-heir-three-ages-crop-3x.png)

- **Every kingdom's family looks alike.** Three kingdoms' generation-2 adults are near twins, because the family markers are constants (`FAMILY` in src/art) and only small params vary. That's right for a game with one dynasty per save, but a second dynasty (the parked "new dynasty" mode) would need its own cape colour and crest.

  ![Three kingdoms' adults, 3x](../../docs/pr-media/21/lineup-three-kingdoms-crop-3x.png)

## 2. The grandfather's chest clip

The clip as shipped. Generation 1 kneels and hides the blade on arrival; two runs later, generation 3 opens the chest, the camera pushes in to 3 m, and the grandfather fades in behind the chest and lowers the blade.

| Generation 1 hides it | Generation 3: push-in | The grandfather places it | The heir lifts it |
|---|---|---|---|
| ![](../../docs/pr-media/21/chest-gen1-hiding.png) | ![](../../docs/pr-media/21/chest-gen3-push.png) | ![](../../docs/pr-media/21/chest-gen3-placing.png) | ![](../../docs/pr-media/21/chest-gen3-lift.png) |

**It needs the close-up, and the close-up works as framing.** Heads are about 90 px, as the stash's `STAGE.distance` comment intends, and the blade, the lid and the ghost all fit. The game camera could not carry this beat: at 13 px a face shows no resemblance.

**But the beat, "grandfather, same face, older", doesn't read yet**, for three reasons visible in the stills:

1. **The ghost loses every family colour.** `buildAncestorFigure` gives him a blue emissive tint at low opacity, so the cape, sash, hair and beard all turn the same pale blue. The costume is the one thing that says "family" at any distance, and the flicker removes it.
2. **The present heir's face is never seen.** The heir kneels at the chest's front-left corner, turned to it, with the camera behind them, so the frame shows the back of a bald head, cut by the frame's left edge. There's nothing to compare the ghost's face to.
3. **In the slice, both of them are old.** Generation 3's heir is old under `ageFor`, and the ghost is generation 1 shown `atAge(look, 'old')`. "Same face, older" becomes two bald old men, and the age contrast that tells grandfather from grandchild disappears.

### Small fixes (proposed, not built)

Each is a few lines in one owner's folder. Together they make the clip show who is who and that they are kin.

| # | Fix | Where | Size |
|---|---|---|---|
| F1 | Keep the ghost's colours: drop the blue emissive (or make it a faint warm one) and raise opacity to about 0.6, so the crimson cape, sash and white beard show through the flicker. This also changes #165's capsule, which uses the ghost's blue as its one cool accent | `src/systems/generation/stash-scene.ts`, `buildAncestorFigure` | 2-3 lines |
| F2 | Turn both faces to the camera: kneel the heir at the chest's front-right, facing it, so the camera sees a three-quarter face; turn the ghost a little towards the camera; nudge `STAGE.focus` right so the heir's head is inside the frame | `src/systems/generation/stash.ts` (`STAGE.kneel`, `STAGE.ancestor`, `STAGE.focus`) | 3 numbers |
| F3 | Make the opener visibly younger than the ghost. With three generations, `ageFor` gives generation 3 "old", the same age as the ghost. Starting the cycle at adult (gen 1 adult, gen 2 old, gen 3 young) has a young heir open the chest and meet the grandfather they played two runs ago, now old. Alternatively, show the ghost at the age he was when he hid the blade | `src/systems/generation/rules.ts` (`AGES` order), or `stash-scene.ts` (`atAge`) | 1 line |

F3 changes which age each generation is played at, so it's a design call for Adam. F1 and F2 are pure staging. None of them is needed for the stranger playtest (#34) to run, but the clip is the store-page moment ([14-m2-brief.md](14-m2-brief.md)), so they belong before any trailer capture.

## 3. The visual comparable (O6)

**Tunic** (Isometricorp Games / Finji, 2022) is the closest shipped game to what M2 looks like:

- **The same camera problem.** A fixed, high three-quarter camera over hand-built rooms, with a small hero who must read by silhouette and one costume colour (Tunic's orange fox in a green tunic, our heir in a crimson cape).
- **The same surface.** Flat-shaded, low-to-medium-poly geometry, no textures, soft gradients, saturated greens with warm accents, and a low warm sun throwing long shadows.
- **The same tone.** Storybook adventure, wonder over grit, which matches 05's forbidden word "gritty".

Where we differ: Tunic leans on heavy bloom, depth of field and fog, and on dark dungeons. We keep everything crisp and lit, and our hero is a family that ages, not one creature.

Runners-up, and what each is the comparable *for*:

| Game | Shares | Doesn't share |
|---|---|---|
| Death's Door (Acid Nerve, 2021) | Overhead room-to-room action camera and pacing, a small hero in big rooms | A grey, desaturated, melancholy palette: the opposite of our warmth |
| Hades (Supergiant, 2020) | The camera angle, the warmth, and the run rhythm the brief already names | Painted 2D characters at far higher detail; it's the feel comparable, not the look |
| The Legend of Zelda: The Wind Waker (Nintendo, 2002) | Cheerful saturation and a storybook world | Cel shading with outlines, and a third-person camera |

**Heir contrast (O6's third comparable): Rogue Legacy 2** (Cellar Door, 2022). Its heirs differ by random traits and classes, and its castle forgets. Ours differ only by age and a few looks, wear the same family costume, and walk a kingdom that remembers. That's the one-line pitch against it.

## What this closes

- **O5:** answered. The family reads at camera distance through costume, and the clip has its close-up. F1-F3 are the follow-up, filed as issues when Adam picks them.
- **O6:** answered. Tunic is the visual comparable, Hades the feel comparable, Rogue Legacy 2 the heir contrast. A reference image stays unchosen; this doc names the game and doesn't download stills from it.

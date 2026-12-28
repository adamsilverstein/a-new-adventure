# deep/ - something under the jetty (#779)

Once per family, before it has met Old Tollan, a dark shape as wide as the river swims north under the heir, toward the bridge. Two yellow eyes open, and shut before it is gone. Nothing is said about it.

It can come on both roads (`DEEPS` in `rules.ts`): at the ferry landing in the west and at the stepping stones in the east, in whichever channel is nearest the heir. The channels at the stones are narrower than its head, so it is smaller there, and it only sets out where its eyes stay over water all the way (`startFor`, tested for every channel and state). The room has to be quiet for 0.7 s first: no enemy awake, no line, lesson or note up, no cutscene or card. It lasts 3.2 s. If an enemy wakes or a line comes up in the middle of it, it sinks in 0.35 s and is still owed.

| | |
|---|---|
| Consumes | `room:entered`, `room:exited`, `bark:show`, `bark:hide`, `note:shown`, `cinematic:*`, `run:started`, `generation:started`, `intro:finished` |
| Reads | `kingdom.guardians.troll`, `ctx.entities` (the heir, enemies and whether they are awake), `ctx.time.elapsed` |
| Writes | `kingdom.systems.deep` (`seen`: the generation that saw it) |
| Debug | `__game.deep`; `__game.do('startDeep')` starts it now |

**Drawing** (`view.ts`). One card just over the water, painted by its own shader and drawn after the water. The banks, the stones and the jetty are higher and hide the rest of it. It is drawn too small to see for three frames as the room opens, so no shader is built when it comes.

Reduced motion: it lies still, looks, and is gone.

# src/art/ - owner #51

The shared procedural art library: palette, materials, lighting presets, the parametric heir builder and its clips, and (from [#60](https://github.com/adamsilverstein/a-new-adventure/issues/60)) the village and forest kit pieces. No AI-generated meshes and no downloaded assets; everything is built in code with Three.js.

The look is the warm storybook answer to Q2 in [14-m2-brief.md](../../planning/game-design/14-m2-brief.md): flat-shaded medium-poly, soft gradients, a warm low sun, saturated greens and terracotta, and a warm rim on the heir. That holds for the village and fades with distance from it: the forest is dimmer and greener, the river cold and misty, the ruined bridge dark with a few warm lamps, always short of gritty (#573, [Light and air](#light-and-air)). Keep look choices in `PALETTE`, `materials` and `LIGHTING` so a different answer is a data change.

## Import rules

- **Any system may import it**, as `@art/...` (like `@core/...`). It is a library, not a system: no `GameSystem`, no events, no `ctx`.
- **It imports only `three` and `@core/...`.** ESLint (`ana/art-imports`) fails the build if a file here imports a system or anything else.

```mermaid
flowchart LR
    core["@core"] --> art["@art"]
    three --> art
    art --> player & world & story & generation & guardian & enemies
    art --> renderer["core/renderer.ts (lights)"]
```

## Contract

| Export | Shape | Used by |
|---|---|---|
| `buildHeir(look: HeirLook): HeirModel` | `{ group, clips: Record<HeirClip, AnimationClip>, mixer, pose(clip, t?), ownMaterial(), mesh, rig, body, triangles, height, dispose() }`, `HeirClip` = `'idle' \| 'walk' \| 'dash' \| 'attack' \| 'kneel'` | player/ (the heir), generation/ (ancestor flicker), story/ (villagers), settings/ (family tree) |
| `lookFor(seed, generation, age): HeirLook` | Deterministic: the same family seed and generation always give the same params, at any age | generation/ (writes `kingdom.heir.look`) |
| `atAge(look, age): HeirLook` | The same heir at another age ("same face, older") | the grandfather's chest flicker |
| `PALETTE`, `PALETTE_SAFE`, `paletteColour(key, colourSafe)` | Named hex colours; colour-safe alternates for the few that carry information | everyone |
| `material(key, options?)`, `materials.<name>` | Shared, cached, flat-shaded materials. Never mutate one; clone it | world/, enemies/, loot/, story/ |
| `gradient(geometry, bottom, top)` | Bakes a soft vertical gradient into vertex colours; draw with `materials.vertex` | kit pieces |
| `createLights(scene)`, `applyLighting(scene, area)`, `LIGHTING` | Named lights (`sun`, `sky`) and per-area presets (`village`, `forest`) for sun, sky fill, background, fog and the heir rim | `core/renderer.ts`, world/ on area change |
| `@art/look/index`: `createSetPiecePainter(renderer)` | The painted set-piece look (D41, option A): `card(look, generation, aspect)` draws the heir's painted portrait, from hair to thigh in the right part of the card in one of four stances, with the words in the left (`CARD_WORDS`), `hearth(fire, share, aspect)` draws the fireside where an old heir hands on a shield (`look/hearth.ts`, #589), `scene(scene, camera)` draws a frame through the 64-colour painted palette. Load it with a dynamic `import()` so it stays out of the first load | `core/setpiece.ts` (the generation card and the chest close-up) |
| `@art/glyphs`: `controlGlyph(control, spellId?)`, `controlSvg(control, className, spellId?)`, `spellGlyph(spellId)`, `TouchControl` | The 24 px glyphs of the on-screen controls (stick, Attack, Dash, Use, Cast as its spell's glyph, and Map and Pause) and of the spells, as SVG markup filled with `currentColor`. No three and nothing from `@art/index`, so importing it adds nothing to a system's load | touch/ (its buttons), hud/ (touch hints, the spell glyph), settings/ (the menu footer on touch) |
| `withRim(material)`, `RIM` | The warm fresnel rim as a shader patch with shared uniforms | anything that should read like the heir |

`HeirLook` and `HeirAge` live in `@core/types` so saves and events can carry them without importing three.

### The heir

```ts
import { buildHeir, lookFor } from '@art/index';

const heir = buildHeir(kingdom.heir.look ?? lookFor(kingdom.seed, kingdom.generation, 'adult'));
scene.add(heir.group);                       // feet at the origin, facing +Z, metres
heir.mixer.clipAction(heir.clips.walk).play();
// each frame: heir.mixer.update(realDt)
// on removal: scene.remove(heir.group); heir.dispose();
```

- **One draw call per heir**: one `SkinnedMesh`, vertex-coloured, with one material shared by every heir (`materials.heir`, with the rim). **Never change `mesh.material` in place**: setting its opacity, colour or emissive changes every heir on screen. For the ancestor flicker's translucency or a hit flash, call `heir.ownMaterial()`: it swaps in a copy for this heir with the rim put back (a plain `clone()` loses it) and `dispose()` frees it.
- **19 bones** with fixed names (`BONES`); clips are baked per heir from shared deltas, so the old heir keeps his hunch through every clip.
- **Parts**: `head.ts`, `clothes.ts`, `limbs.ts` and `sword.ts` build onto a `Skin` (`skin.ts`), the kit's `Parts` with bone weights. A part follows one bone, blends into a second down its length, or takes a `weigh` function (the skirt follows the thighs). 6,900 to 7,700 triangles by age, hair and beard; the test holds every style under 8,000.
- **Drawn back to front**: `Skin.build()` orders the faces from the heir's back to the front, because the grandfather's ghost writes no depth. Thin cloth that must keep its colour on him needs two layers, like the sash.
- **Gaits**: the walk is a different length per age (young 0.66 s, adult 0.8 s, old 0.96 s). Scale playback with `action.timeScale` to match ground speed rather than assuming one length.
- **`kneel`** goes down over the first 40% and holds. Play it with `setLoop(LoopOnce, 1)` and `clampWhenFinished = true`, then cross-fade back to `idle`. `pose()` does this for stills.
- **`height`** is the top of the head, for bubbles and name tags. Young about 1.48 m, adult 1.73 m, old 1.63 m (varies a few percent per heir).
- **Scale against the greybox**: the heir is 1.5-1.7 m, smaller than the greybox capsule (about 2.1 m) the camera and props were tuned around. When player/ swaps it in (W2-01), check the camera framing ([#59](https://github.com/adamsilverstein/a-new-adventure/issues/59)); it may want a small nudge in.

### Look params

`HeirLook.params` keys, each in [0, 1] (readers default a missing key to 0.5, or 0 for the style picks):

| Key | Effect |
|---|---|
| `height` | 0.955x to 1.045x of the age's height |
| `build` | 0.85x to 1.15x girth, waist and chest |
| `hairTone` | Sandy, copper, auburn, chestnut to near black (white for the old, with a trace of it) |
| `skinTone` | Light to brown |
| `tunicShade` | One of three tunics to an age: greens for the young, blues for the adult, browns for the old |
| `cut` | Young: mop, crop, curls, loose or braid. Adult: tied back, crop, loose, braid or curls. Old: half have the bald crown with a white ring, the rest tied back or loose |
| `beard` | Young: none. Adult: none, moustache, short or full. Old: none, moustache, short or long |
| `eyes`, `gaze` | Eye colour; wide-eyed under thin brows, or narrow under heavy ones |
| `nose`, `broad`, `droop` | The nose's length and width, and how far its tip hangs |
| `jaw`, `oval`, `brow` | Square to pointed chin; long to round head; how the brows slant |
| `hairStyle` | Only for looks saved before #800, which have no `cut`: those heirs keep the hair, beard and colours they had |

**Likeness** (#800): `lookFor` works down the line from the first heir. Each heir takes about four in ten of the features from their parent, a little changed, and always the hair colour or the nose. Skin is always handed down. The cut and the tunic step on each time, so neighbours differ, and hair always stands off the skin in brightness (`HAIR_APART`).

Family markers never vary: the crimson cape with a gold hem, collar, sash and gold brooch, and the heirloom sword. Faces do not read at game distance; costume carries the family, and the head-to-body ratio, cape length, tunic colour and gait carry the age (see [art-spike/REPORT.md](../../art-spike/REPORT.md)).

### Lighting

`core/renderer.ts` calls `createLights(scene)` at boot, which applies `village`. Switch with `applyLighting(scene, 'forest')` when the heir enters a forest room (world/ owns that call). Presets set the sun, sky fill, background, fog and the rim uniforms together. Two lights, fewer than the greybox had, so the village frame time does not grow. The renderer uses `NeutralToneMapping`, which keeps the palette saturated.

### Light and air

Retro in the light, modern in the geometry (#573): colours shift from violet and teal shade to gold light, and the edges of light break into an ordered dither, over full-resolution 3D. `look/` holds it:

| File | What it does |
|---|---|
| `moods.ts` | One `Mood` per region: sun angle, five colours from shade to sun, mist, shafts, treetops, grade. `moodFor(place, distance)` blends them by distance from the village |
| `air.ts` | `enterAir(room)`: world/ says where the heir is and what gives light there; the mood eases over 1.1 s. Holds still under reduced motion. `dimAir(amount, seconds)` takes a room's light out for a moment in a fight, on game time, down to `NIGHT` in `moods.ts` at 1; entering a room gives it back |
| `atmosphere.ts` | Teaches three's built-in Standard and Lambert shaders the painted light, leaf light, lamps and mist, through uniforms shared like `RIM` |
| `post.ts` | Contact shade and sun shafts at half size, glow round anything brighter than white, tone map and grade |
| `beyond.ts` | The sea of mist and rows of treetops past the walls, and the sky a low camera sees over them |
| `sky.ts` | Draws the frame, at the level `core/quality.ts` picks: `full`, `glow` (no contact shade, and shafts in the materials instead of a pass), `plain` (no glow either, smooth light) or `off` (three's own light, straight to the canvas, in the room's own tone: `toneOf`). Steps change values, never shaders: a rebuild stops the game |
| `fades.ts` | What a step adds or takes away comes and goes over a second (#668) |
| `footprints.ts` | Soft round shadows for the last step, which has no others: under what stands in a room, and any figure with `userData[FOOTPRINT]`. One draw call |

- **Figures stay clear.** `withAir(material, 'figure')` gives enemies, guardians and villagers steady light, no dither and an edge light. Unlit see-through materials (warnings, exits, pins) get no mist and no contact shade.
- **A material with its own `onBeforeCompile`** has to call `joinAtmosphere(material, shader)` in it and put `atmosphereKey(material)` in its cache key.
- **Something new to draw needs its shader built ahead**, or the game stops the first time it shows: up to a second on a graphics card that has never seen it. Queue it once with `ctx.shaders?.add(() => piece)`, as `guardianFirsts` in guardian/, `ebbFirsts` in ebb/ and `riverFirsts` in world/ do. Give it the real piece, with its real shadows and colours and at least one triangle, and never dispose of it. world/ builds one shader a frame while no enemy is about, and draws it once too small to see: drivers leave part of the work to the first draw. The large ones (standard and Lambert materials) can hold a frame for a sixth of a second there, so each waits for the black behind a door. camera/ adds the see-through copies by itself. `e2e/first-entry.spec.ts` walks into every room and fails if one still builds a shader.
- **To glow, be brighter than white**: a `MeshBasicMaterial` colour times 2 or more. Only flames, lamps and glints should.
- **Figures come first.** Mist barely touches them, enemy outlines brighten as a place gets duller (`atmInk`), and mist parts at every doorway (`atmDoors`).
- **Without a GPU** (a renderer that names itself SwiftShader, llvmpipe or Microsoft Basic Render, as on CI) the game keeps three's own light from `applyLighting`. `?air=1` forces the light and air on in a dev or test build.
- **Each river room has one strong light** (#639): the seal's lamps, and everywhere else a lane of moonlight across the floor, from `KEY_LIGHTS` in world/'s `wildness.ts`, with paler water where it falls. It is cold, so that the heir's warm colours stand out in it; a warm one took them. Windows of houses by the river are lit too (`lamps.ts`, from the `panes` a building names).
- **Lamps** are room data (`RoomStateDef.lamps`), drawn by world/'s `lamps.ts`. A room has at most `MAX_GLOWS` (8) lights.
- The painted set pieces turn all of it off (`withPlainLight`), so the family keeps its colours.

### The environment kit (`kit/`)

`kit.<piece>(params)` returns a `Group` whose static parts are merged into **one vertex-coloured mesh**: one draw call per piece, however many parts. Pieces are visual only; world/ keeps every collider, health value and interactable. Origin at the footprint centre on the floor, +z towards the camera, and every piece takes a `seed` so a room looks the same on every visit.

| Group | Pieces |
|---|---|
| Ground | `ground(rect, style)` (grass, forest floor or flagstones, colour patches sampled in room space), `scatter` (tufts, flowers, ferns, mushrooms, leaves), `pit` (inward faces only, so it never shows outside the room) |
| Village | `house`, `neighbour` (inn, cottage, smithy), `stoneWall`, `yardWall`, `column`, `platform` (or a wattle hurdle when thin and tall), `fence`, `pot`, `crate`, `barrel`, `chest` (lid separate), `flagpole` (the family chest's banner), `bank`, `well`, `door` (frame and leaf), `plank`, `banner`, `tent`, `stall`, `slab`, `shelf`, `trough`, `billets` and `mallet` (left by a door), `signpost` and `signArm`, `forestGate`, `crackedWall` and `wallRemains`, `sealSlab` |
| Family shield | `buildShield(tier, spent)` and `strapToArm(mesh)` (`shield.ts`, #589): plain boards, then an iron rim, then painted quarters. player/ straps it to the heir |
| Nature | `tree`, `grove` (fills a block), `treeLine` (wooded boundary, with a landmark if asked), `woods` (what stands beyond a room's boundaries), `thicket`, `bramble`, `rock`, `rockPile`, `stones`, `stump`, `rottenLog`, `log`, `campfire`, `woodpile` |
| Ruins and river stone | `ruinWall`, `debris`, `spoil`, `fallenStone`, `marker`, `parapetStub`, `brokenFlags`, `bankStones`, `earthBank`, `menhir` (a standing stone of one of four shapes). `src/systems/world/block-names.ts` picks these by a block's name; an unnamed `rubble` block is still a `rockPile` |
| Forest set pieces | `standingStone` (the plain one, which carries runes), `outcrop`, `planks`, `banks` (pebbles and reeds round water), `shrine` and `sealStone` (glow part separate, to pulse), `stashChest` (open on top) and `stashLid` (hinges at `STASH_HINGE`) |

Stone and wood are built from two sets of parts, so new pieces should start there:

- `kit/carve.ts`: `hewn` and `Stone.cut` slice a convex block the way rock breaks, `Stone.chip` wears its edges, and `addMoss`, `addCracks`, `addLichen` and `addTuft` dress it. `Stone.topAt` gives the surface to lay moss on.
- `kit/timber.ts`: `addBark` (ridged trunks), `addGrain` (sawn ends with rings), `addSplinters`, `addStub`, `addBrackets` and `addToadstool`. `lie` says which way the grain runs.

world/ picks a piece from the block's kind and area, and from its id where the id names the thing (`tent-w`, `felled-log`, `campfire`, `stall`, `shelf`, `thicket`). A level team that wants a different piece for a block can name it that way.

The village's structures live in `kit/buildings/`, built from a few shared parts:

- `courses` lays staggered stones on a face, `gableRoof` lays tiles or thatch over a sagging deck, `ivy` and `foliage` hang leaves, `beam`, `batten`, `block` and `board` are hewn timbers and dressed stones. `on(parts, face, ...)` places a part on any side of a piece.
- Stones, tiles and timbers are each a little out of true and never overlap flat, so none share a plane (#442). Keep it that way: `npm run art:coplanar` finds the ones that do.
- Backs and undersides the camera never sees are left off (`pillow`, `batten`, a boundary wall's `bare` side). Something closed must stay behind them: three.js draws shadows from back faces, so an open sheet casts none.
- A house stays under 4,000 triangles however wide its footprint.
- `house` is the family's, and `house(f, step)` shows it 0 to 3 steps mended (#700) with every door and window in the same place; `userData.lights` says where its lights go. `neighbour` builds the others through the same `raiseHouse(parts, footprint, look)`, each told apart by its roof: slate and dormers, thatch and a stork, a low plank wing. Parts marked `solidOnly` (decks, barge boards, wall cores) vanish while the piece is faded, so the heir behind is dimmed by the outside alone (tested). `Parts.origin` moves where parts land, to build a wing about its own middle.
- `yardWall` is every boundary wall. It splits into stretches between piers, each with its own top (caps, tiles, raised, tumbled) and at most one big thing on its face (ivy, roses, a trained fruit tree, limewash; timbers or a hanging indoors). Nothing stands further into the room than ivy, and it stays under 300 triangles a metre (tested). `stoneWall` is the plain one, for walls inside a room.
- A piece between the heir and the camera fades, and each camera-facing layer dims the heir by a fifth, hidden or not. Keep layers few: `sleeve` for a core that something covers, `flush` for timbers on an end wall, short laps on a roof.
- `seen` drops the faces the camera can never see. Use it only on things already in shade, since it also thins their shadow.

Trees and bushes come in kinds, in `kit/trees.ts`: `addSpecies` draws one of `SPECIES` (round, oak, birch, cedar, poplar, alder, apple, fir, spire, scots, snag) and `addShrub` one of `BUSHES`. `grove`, `treeLine` and `thicket` take a habitat, `{ region, wild }`, which picks the kinds that grow there; world/ passes `wildness(roomId)`, 0 at the village to 1 at the end of the river. The further out, the cooler the leaves and the more moss, ivy, lichen and dead wood. A block's id can name its kind (`oak-nw`, `apple-3`, `alder-s`). Tell a new kind apart by its outline from above, then by colour.

`kit/landmarks.ts` has the big pieces a room is known by (a hollow oak, an arch, a crag, giant toadstools, a heron's nest, a boat's ribs). They stand in a tall boundary with a `side`, over the boundary's own collider and never further into the room (tested). `LANDMARKS` in `world/wildness.ts` says which room has which.

Everything leafy is built from `kit/foliage.ts`: `addClump` (a dark core shingled with folded leaves), `addTrunk` (ridged bark and roots), `limb`, `addPineBoughs`, `addBriar`, and the tufts and ferns of `scatter`. Its leaves are single-sided and face outwards, so a shape that will be seen from behind needs `materials.cloth`. A forest room has about 80 m of `treeLine` at up to 300 triangles a metre (tested), drawn twice with shadows, so spend detail on single trees (`rich`) before boundaries.

Props are joined from the parts in `kit/joinery.ts`: `board` (a plank, strap or dressed stone with a paler worn edge), `stud` (rivets and nails), `turned` and `hoop` (pots, barrels), `quilted` (linings) and `convex` / `prism` for anything else flat-faced. The seed picks one of eight kinds of `pot`, six of `crate` and eight of `barrel`: three plain ones each, and the rest from `kit/vessels.ts`. Every kind fits the same collider, and the habitat picks its clay, its load and how weathered and overgrown it is. A crate with `userData.open` has no lid, so it cracks along its top rails. Budget: under 900 triangles for a plain thing the heir breaks near home, 1,500 for any kind anywhere, 3,000 for a chest (tested).

### Loot (`loot.ts`)

`coinGeometry(r)`, `sackGeometry(r)`, `cairnGeometry()`, `bladeGeometry()`, `crestGeometry()` and `crestBarGeometry()` (over a stash), `bridgeIronGeometry()` (the troll's gift), `flameGeometry()` (every bolt of fire, flying towards +z), `dizzyStarGeometry()` and `shardGeometries(kind)`: plain geometry for the systems, built fresh on each call, so the caller disposes it. The sack, cairn and flame are vertex-coloured; the others take one colour from the caller's material.

### Creatures (`creatures/`)

The enemies' models: `rusherModel(runt?)`, `casterModel()` and `critterModel()`. Each returns plain geometry in the vertex-coloured look, a `body` and an `outline` hull (the rusher adds two `legs`, the critter a `wing`). enemies/ adds the materials, tells and movement, and builds each model once for every body of its kind, so never dispose one.

The Old Stag and its fawn are `stagModel()` and `fawnModel()`: a `body` and an `outline` per limb, each with its pivot at the origin, hung from the joints in `DEER` (torso, neck, head, four hips, four knees). The `glow` limb, antlers and eyes, is apart so guardian/ can light it cold or warm. `growth.ts` has the ferns and flowers that grow on the old guardians.

Build a new creature with `Creature` (`creatures/shapes.ts`):

- `mass` for the big shapes, which also make the outline. `detail` for claws, fur, eyes and trim, which don't, so the outline stays one clean line. `silhouette` for a plain stand-in when the real shape is too ragged to outline (the caster's robe).
- `loft` (`creatures/loft.ts`) skins a body, neck or head over cross-sections, and `spike` places a tuft, thorn or leaf along a direction.
- `tapered` makes horns, limbs and tails along a curve, `folded` makes hanging cloth, `hull` makes the outline.
- Budget: 5,500 triangles for the whole creature, outline and legs included, 2,000 for anything that comes in packs (tested). A guardian, one to a room, may go higher: 7,500 for the stag, 4,800 for the fawn, 8,000 for the troll without its outline.

### Villagers (`villagers/`)

`villagerModel(role, second?)` returns one merged, vertex-coloured geometry per role, feet at the origin and facing +z, and `villagerMaterial()` the one material they share. story/ places them, sways them and owns their colliders. Each model is built once and kept, so never dispose one. `second` is the other look of a role two people share (the woodcutters).

Build a new one with `Figure` (`villagers/figure.ts`), in `grownups.ts` or `children.ts`:

- `head` draws the face, then calls `wear` to add hair, hat and beard measured in head radii. `arm`, `fist` (round a shaft), `hand` (open) and `shoe` are shared by all of them.
- `turned` and `panel` make round clothes and ones open at the front, and `trim` and `fringe` follow the folds of `folded` cloth.
- Children are about four heads tall with short legs, not small grown-ups. The game camera looks down on them, so put who they are in the hat, the shoulders and what they carry.
- Keep red capes for the family, and leave villagers without an outline, which is for enemies.
- Budget: 3,700 triangles (tested), one draw call.

### The living ground (`kit/living/`, [#578](https://github.com/adamsilverstein/a-new-adventure/issues/578))

Outdoor floors, what grows on them and the water. Built fresh for each room and disposed with it, unlike the cached kit pieces.

| File | What |
|---|---|
| `field.ts` | `groundField(layout)`: wear, mud, shade, edge and growth on a 0.25 m grid. Paths are routed between the exits and round what blocks them. Same seed, same ground |
| `ground.ts` | `livingGround`: the floor as one mesh of flat facets at y = 0, coloured from the field. Decals (scuffs, tell rings, exit pools) still lie on it |
| `grass.ts` | Tufts, flowers and ferns, instanced in patches of about 9 m. Roots take the ground's colour. `grow(ms)` brings them up over several frames; `setShare` thins them, by `GRASS_SHARE` per quality step |
| `trample.ts` | What parts and cuts the grass, where a swing has mown, and where a warning needs it gone: two small textures the grass and the floor read. Only cells still moving are stepped |
| `shore.ts` | `layShore`: where the ground is drawn to end round water and pits, and how the bank breaks down. Only drawn: what the heir stands on or falls into stays the room's rectangles, and ground never reaches further over a drop than the heir can stand (`OVERHANG`, tested) |
| `dressing.ts` | Stones, reeds and turf along those edges. Nothing here has a collider |
| `wave.ts` | `waveGrass(centre, radius, strength)`: a ring running out through the grass, for whoever calls it each frame. One at a time |
| `clippings.ts` | The pool of cut blades |
| `stream.ts` | `streamMaterial` (current, depth steps, foam, glints, rings) and `stream(layout)`, which points it at a room: distance to the nearest edge and the current's direction, in one small map |

`art/wind.ts` holds the one wind they share. world/ alone calls `advanceWind`; anything else that should move with it binds `WIND` and uses `windGust()` from `WIND_GLSL`. `windStrength` is 0 for reduced motion, which stills grass and water alike.

### The river kit (`kit/river/`, [#266](https://github.com/adamsilverstein/a-new-adventure/issues/266))

Same rules as the kit above, but **not** exported from `@art/index` or `kit/index`: the river loads after the title card (M3a definition of done), so world/ imports it on demand. A test fails if either index starts importing it.

```ts
const { riverKit } = await import('@art/kit/river/index');
const piece = riverKit.water({ w: 8, d: 3, seed });   // { group, along, stones }
```

| Piece | Notes |
|---|---|
| `water({ w, d, along?, shallow?, depth?, burnt?, banks?, stones? })` | `{ group, along, stones }`. Surface below the floor (`WATER_LEVEL`: -0.22 open, -0.1 ford) inside a dark inward-facing earth lip, so cut the ground round it like a pit. Drawn by `streamMaterial` (see The living ground), which needs `along` (the current's axis) and `stones` for its map. `banks` lists the stretches of edge that meet dry ground (default all four sides): leave out an edge another piece of water continues past, so joined pieces read as one river. `shallow` shows ford stones (`stones` scales how many); `burnt` floats ash. 2 draw calls |
| `sandbar` | Silt bar for a `silted` state: rippled sand, driftwood, pebbles, reeds |
| `reeds`, `willow`, `willows` | Reed beds with cattails and plumes (an `overgrown` channel), a weeping willow of arching fronds and leafy strands, or willows filling a block. `burnt`: black stubble with embers, bare boughs |
| `mill({ w, d, h, burnt? })` | `{ group, wheel }`. Coursed stone and a timber frame under shingles, an overshot wheel and flume on the +z face over the race (turn `wheel.rotation.x`). Burnt: bare rafters, paddles missing |
| `bridge({ w, d, condition, gaps?, along?, burnt? })` | The troll's bridge, deck top at y = 0. `broken` (base): missing-board gaps at `gaps` (match the room's gap blocks), stringers snapped, rails broken. `mended`: the same gaps boarded with pale new wood, rope, flower boxes. `fallen`: abutments and a metre of deck each end, the span in the river. Pair with `water({ depth: BRIDGE_WATER_DEPTH })` |
| `deckPlank({ w, d, weak? })` | A run of deck boards; `weak` is the marked board the slam breaks (dark, sagging, pale split), its own piece so world/ can remove it on `block:break` |
| `tollPost`, `cairn({ troll? })`, `boat({ capsized?, loose? })`, `boulder` | The toll post (three coins on the sign), a cairn or the troll's larger one with flowers (`slain`), `trollClub()` beside it, a clinker boat or a capsized one, stove in (`died`), the lobbed boulder |
| `troll()` | `{ group, rig, outlines, pose(name, t?), height, meshes }`: Old Tollan, about 2.9 m, seven meshes on a pivot rig, built in `troll-parts.ts`, with an outline hull for each in `outlines`. Poses `idle`, `heave` (club over head), `slam`, `stuck`, `lob`, `sweep`, `sit` (the yield, club dropped), `fall`; `t` eases from idle for wind-ups. guardian/ keeps the outline, tell ring and flash |
| `reedCaster()` | `{ group, orb }`: the river caster in a reed cloak, one mesh; `orb` is where enemies/ grows its charging orb |

Build new river pieces from `kit/river/joinery.ts`: `board`, `block`, `pebble`, `masonry` (a wall of separate stones), `frond` (a leaf that shows from both sides) and `Faces` for anything else.

Open water (`RIVER.deep`) is under a third of the value of grass, path and every deck colour (tested), so a gap over water reads as a drop in greyscale, not by hue (#143). River colours live in `RIVER` (`kit/river/common.ts`) so they stay in the river chunk.

## Review captures

```sh
npm run art:capture     # contact sheet: young, adult, old at game distance (1:1 pixels) and portrait
npm run art:heir        # the heir close up in every clip, at three ages, to check the skinning (SEED, GENERATION)
npm run art:village     # the real game's village at 1280x720, with the three heirs standing in it
npm run art:kit         # every kit piece, with meshes and triangles
KIT_SET=river npm run art:kit -- <outDir>        # the river kit only
KIT_SET=plants npm run art:kit -- <outDir>       # every kind of tree and bush, landmarks, boundaries and scatter, burnt ones too
KIT_SET=props KIT_ZOOM=1.6 npm run art:kit -- <outDir>     # props and loot, chests shut and open
KIT_SET=enemies KIT_ZOOM=2.6 npm run art:kit -- <outDir>   # the enemies, outlined as in play, close up
KIT_SET=guardians KIT_ZOOM=2 npm run art:kit -- <outDir>   # the stag, the fawn and the troll in the beats of their fights
KIT_SET=villagers KIT_ZOOM=1.7 npm run art:kit -- <outDir> # the villagers, front and back, and beside the heir
KIT_PIECES='troll club,chest' npm run art:kit -- <outDir>  # only the named pieces
npm run art:rooms -- <outDir> <prefix> [rooms]   # game-camera shots of rooms, draw calls and GPU frame time
CHANGED=room:state,... COLOUR_SAFE=1 npm run art:rooms -- ...   # doors showing tells, colour-safe
```

`art:kit` draws on the GPU; `ART_SWIFTSHADER=1` uses software GL instead.

Both write PNGs under `art-spike/screenshots/` (or to a directory passed as the first argument) and take a port from `ART_SPIKE_PORT` / `ART_GAME_PORT`.

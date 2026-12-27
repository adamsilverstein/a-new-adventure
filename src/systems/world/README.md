# world/ - owner #4

Greybox village (family house, a few streets) and 8 linked rooms, doors and transitions, wordless onboarding (pots, pot corridor with a weak enemy, dash gap, cracked wall with a hidden chest). Places breakables and chests, renders door tells for changed rooms.

**Shared data:** `rooms/` is the room format and data. It is the only part of any system that other systems may import (generation/, loot/, enemies/ read it). Change `rooms/types.ts` only additively, and say so in your PR.

| | |
|---|---|
| Emits | `room:entered` (with `spawn`), `room:exited`, `door:opened`, `chest:opened`, `wall:broken`, `fx:impact` + `fx:shake` (heir fell into a pit), `block:broken`, `door:unsealed`, `waystone:lit`, `waystone:travel` (E at a lit stone) |
| Consumes | `run:started` (enter the start room), `settings:changed` (colour-safe palette), `cinematic:started` / `cinematic:ended` (hide door-tell labels and edge pins), `seal:broken` (unseal doors, light waystones), `block:break` (drop a plank), `waystone:travel` (move the heir), `magic:changed` (`mods.revealRadius`, the lantern moth), `goal:point` (draw or put away the goal's star) |
| Writes | `ctx.entities.currentRoomId`, `ctx.run.roomsVisited`, `kingdom.room(id).visited` and `.cleared`, `kingdom.waystones`, breakable damageables, chest and waystone interactables, static colliders |
| Reads | `kingdom.room(id).stateId` / `.changedInGeneration` (chosen by generation/), `kingdom.inheritedChest.opened`, `ctx.entities.player` (doors, pits) |

## Room graph

```mermaid
flowchart LR
    village -- east --> pot-corridor -- east --> dash-gap -- north --> cracked-wall -- west --> back-alley
    village -- north --> market-street -- north --> back-alley
    back-alley -- west --> chapel -- south --> well-yard -- east --> village
    well-yard -- south --> cellar
```

The onboarding chain runs east from the family house; back-alley loops it home through the market or the chapel, so there is always a walk back to the bank. The village's north and west doors are open from generation 1 on purpose. Only the pot trail steers new heirs east, nothing gates them, so a playtest can show whether strangers follow it. If they don't, a base-state barricade on those doors (`blockedDoors`) until the cracked wall is broken is the fallback. Water is visual only for M1; slowing the heir would need a speed hint that player/ reads.

## Files

| File | What |
|---|---|
| `rooms/<room>.ts` | One base layout per room |
| `rooms/variants.ts` | Per-generation states (`VARIANTS`), merged into `ROOMS`. **generation/ (#7) owns the content of this file** |
| `rooms/derive.ts` | `deriveState(base, patch)`: describe a variant as edits (remove/add blocks and props, swap spawns, block doors) |
| `rooms/index.ts` | `ROOMS`, `START_ROOM`, `changeableRooms()`, `reachableRooms()`, `validateRooms()`, `MAX_DASH_GAP` |
| `rooms/forest/`, `rooms/river/` | The forest's fifteen rooms (M2) and the river's fifteen (M3a, stubs until #267-#269), one file per room, with their team sets |
| `geometry.ts` | Pure door, wall-span and floor-tiling maths |
| `pits.ts` | Pure fall rule |
| `waystones.ts` | The waystone pair (D35): where each stands, its partner and the seal that lights it |
| `build.ts` | Builds one state into meshes, colliders, damageables and interactables |
| `river.ts` | Pure layout for river rooms: joined water and its banks, the troll bridge's deck, the mill's turn |
| `living.ts` | The living floor (#578): a room's data as a layout for the ground kit, and what the game does to its grass |
| `tells.ts` | Door tell visuals |
| `barred-lines.ts` | Pure: which line a barred door answers with (`barredLine()`, `BARRED_LINES`), and when the castle gate does (`atCastleGate()`) |
| `goal-pin.ts` | The goal's star and its arrow, and `clearSpot()`, which keeps it off the HUD |

## Contracts

- **Ids.** Breakable damageables and chest interactables are `<roomId>:<propId>`. loot/ maps a smashed id back to the prop's `loot` value.
- **Breakables.** Pot (1 hp), crate and barrel (2 hp), cracked wall (3 hp; a deep crack and loose stones from the start, a new branch per hit). Fixed colliders on `Layer.breakable`, removed on death. Pots, crates and barrels come back each run (not twice in one run); cracked walls and opened chests persist in `kingdom.room(id).cleared`.
- **Floor and walls.** Floor colliders are tiled around `gap` blocks (real holes). Boundary walls have real openings at doors, with a sill and a backstop collider just outside. Everything static is on `Layer.static`.
- **Pits.** The heir has no gravity (`position` is the feet, y = 0), so this is the only fall path. A heir whose centre is 0.3 m inside a gap while not dashing (or below y = -2) is teleported to the last safe spot, with a short dip to black and one soft `fx:shake`. After a fall the lip holds the heir (no repeat falls) until they let go of the stick or walk 2.5 m away. Where they land or are held is always open floor: inside the room, off its walls, clear of every gap and on the side they came from. An heir who still ends up past the walls is put back where they last stood inside (#587). Gaps are 1.5 m and must be at most `MAX_DASH_GAP` (1.8 m); the dash is about 3.4 m, so it clears from about 2 m short of the lip.
- **Spawns.** `validateRooms()` keeps every spawn 6 m (casters 9 m) from each door's arrival point, so walking in, or back in to look at a change, never costs a heart at once.
- **Doors.** Walk-through. The transition fires once the heir's centre is within 0.6 m of the wall line inside the opening. `spawn` is 1.5 m inside the arrival door; that door re-arms once the heir steps out of it. A short black fade plays in the overlay (`.world-fade`). `blockedDoors` get a barricade and a collider. `doors:shut` (an ambush, #588) drops planks across every open door until it is sent again with `shut: false` or the heir leaves; waystones don't answer meanwhile. `doorBlocked()` adds two M3a rules on top: a door `openedBy` another room's state is open while that room is in it (the old ford, when the bridge has fallen), and a door `sealedBy` a seal stays shut until the seal breaks (seal-stone's west door to the river). The river is open in every build since M3a integration (#289); `RIVER_OPEN` in `rooms/river/index.ts` is the one switch that shuts it again. A sealed door shows a stone slab with the seal's rune ring, not planks, and answers E with its own line. On `seal:broken` it opens live: the slab sinks once any cinematic ends, and world/ sends `door:unsealed`, as it does on every later entry while the door is open.
- **River rooms** (M3a, #284). Built from the river kit (`@art/kit/river`), which world/ loads with a dynamic import when a run starts, so it stays out of the first load; a run that starts in a river room waits for it, and without it a river room builds with the shared kit. The kit is drawn over the same room data: every collider, gap, plank and id is as the data has it. Gaps and planks are open water (no black pit), joined into one river where blocks touch, with banks only where water meets dry ground; `water` blocks are shallows drawn just under the floor, so the heir wades. The troll's bridge stands between the base state's two `rail-` walls in every state (every `rail-` wall or stub is a collider only; the kit draws the rails), a gap in the bridge for every gap, plank and stretch of water on its deck, sound boards beside one that doesn't span it, and planks on the deck drawn as the weak boards a slam breaks; elsewhere a plank is a sound jetty or footbridge. Its condition is keyed off the state id, `fallen` or `mended` (a `slain`, or a `spared` or `paid` deed, or a `mended` tell, as fallbacks), else broken. A fallen state that cuts its own break into the deck (river where the span was) draws as a broken bridge with that break, so the boards left match the floor left, and pillars standing in that river are colliders only; without a break, the kit's fallen bridge. A mended state that still has a hole in its deck draws broken, so no drop hides under new boards. A `wall` with id `mill` is the mill, turned so its wheel stands on the `mill-wheel` block. Ids pick river pieces as they do forest ones, each word only on the block kinds it's meant for (`riverPieceFor` in `river.ts`), so props and water keep their own look whatever their id (`willow-chest`, `reed-pot-1`, `mill-pond`): `willow` trees; `reed`/`reeds` rubble or trees; `sand*`/`silt*` rubble or platforms (a sandbar); `boat` rubble, platforms or walls (`capsized`/`upturned`/`wreck` overturns it); `cairn` rubble or pillars (`troll-cairn` is the larger one with flowers); `club` rubble (the troll's club, propped on the cairn to its left); `fire-ring` rubble; `fallen-apple`/`fallen-tree` rubble or trees; `post` pillars (timber); `stone` pillars. `toll-post` props get the kit post and a collider; guardian/ registers its interactable. Boundary walls are wooded, like the forest's.
- **Living ground** (#578). Outdoor floors, grass and water come from `@art/kit/living`; flagstones keep `kit.ground`. Visual only. world/ listens to existing events (`player:attack`, `spell:attack`, `enemy:attack`, `fx:impact`, `enemy:telegraph`, `player:fell`, drops) and tells the grass and water, and changes nothing in combat. Grass is short where enemies start, flat under a wind-up and gone under a drop, so it never hides one. `quality:changed` thins it.
- **Planks** (M3a). A `plank` block is walkable floor in its own rectangle (never laid over a `gap`), drawn as boards with a dark split over a pit cut in the floor. `block:break` for a plank in the current room drops it into the pit and sends `block:broken`; it is a gap for the rest of the visit and whole on the next. A plank that breaks under the heir is one fall, back on the lip. The `placePlank` debug action lays one for specs until the river rooms have their own.
- **Waystones** (M3a, D35). The pair in `waystones.ts`, the village square and the seal-stone, is built by world/ (not room data) while `RIVER_OPEN`. Breaking the forest seal lights both (`kingdom.waystones`, `waystone:lit`); a seal broken in an older save lights them at the next run start. E at a lit stone sends `waystone:travel`, and world/ moves the heir to the partner's `arrive` point as through a door.
- **Cutaway.** South walls are 0.6 m and south doors are low gates. Every tall mesh (walls, buildings, door frames, roofs) has `userData.cutaway = { side }` (a hint; camera/ fades any large occluder). Floors, sills, pits and water set `userData.noCutaway` so they never fade. The room group is `room:<id>`.
- **Barred doors answer.** Bumping, swinging at or pressing E on a barred door shows a short line over it (`bark:show`, id `door-blocked`) and a dull knock (`fx:sound` cue `blocked`), at most once every 2.5 s (`BARRED_REPEAT`). A sealed door says `door.sealed`. Otherwise `barredLine()` picks the line from either side of the door: `BARRED_LINES` names a door whose bar has its own reason (`door.barred.bridge` once the bridge has fallen, `door.barred.ford` while the ford is too deep); a door that only the heir's own room can open says `door.barred.here` ("Something on this side has to change first", the ferry from the landing and the shortcut from the camp); every other door says `door.barred` ("Something on the other side has to change first"). The line reads the kingdom's room states at the bump, while the door's barring is worked out when the room is built; the two agree while states only change between runs.
- **The castle gate answers (#571).** An heir who pushes at the portcullis once the river seal is broken hears that the castle is still to come (`gate.castle`). M3b takes this out when it opens the gate.
- **Arrows give way to a name (#638).** While an enemy's name shows (`@core/nameplate`), an exit arrow or tell pin that would sit under it is hidden.
- **The goal's star (#571).** On `goal:point` a star stands over the door or prop named, or rides the screen's edge with an arrow towards it, on the same box as the door-tell pins. It is a star where exits have a plain arrow and tells their icon, so it reads by shape; it stands in for the plain arrow to the same door. `clearSpot()` places it last, sliding it along the edge off the HUD, the minimap, the touch controls and the other pins. Hidden in cinematics. Debug: `__game.world.pointer`.
- **Door tells.** A door shows the tell of the room *behind* it when that room is not in `base`. Each kind has its own silhouette and motion (collapsed: sagging lintel, rubble, cracks; flooded: water seeping out with ripples; opened wall: broken masonry and thrown bricks; plus overgrown, scorched, barricaded), a floating icon of its own shape 1.2 m into the room, and a caption (`t(tell.label)`) 3 m into the room at 2.1 m height when the heir is within 6 m, so it stays on screen at the room's edges. The icon and caption are away while a cinematic runs, and at the door the heir just came in by until they have been 6 m from it: they came from that room, and the label would only float over what is ahead. A halo pulses if the change happened this generation (`changedInGeneration === generation`). `colourSafe` swaps water to value contrast.
- **Tell board.** A room with `tellBoard` (the village, in the yard by the family house) gets a signpost with one arm per door into a changed room. Each arm points at its door and carries that tell's icon and caption, so every change reads from the first screen of a run at 1280x720.
- **Detour prizes** (QA H2, #112). Every changed forest state adds one chest of 12-15 coins from `rooms/prizes.ts`, merged into `ROOMS` after `variants.ts`. Where a state pays less per run than base, pots there make up the difference. A prop with `prize: true` gets a glint (`glint.ts`): a turning spark and a faint shaft of light until it's opened, in view from the door the heir comes in by. **The lantern moth** (`HeirMods.revealRadius`, 6 m for one): `createReveal()` in `glint.ts` glints every unopened hidden chest and prize within that radius of the heir through walls, with a second glint drawn only where something stands in front of it (`depthFunc: GreaterDepth`), so a chest in plain view isn't doubled. A hidden chest gets the plain glint too. It sits in its own group beside the room build. `rooms/prizes.test.ts` holds every changed forest state to this: at least base per run, a prize of its own on open floor, and in view from the way in. A new forest state fails that test until it gets a prize. River states keep theirs in the room's own file instead (below).
- **River room content** (M3a, #275). Three teams author river states at once, so a river room file carries its states' extras next to its RoomDef: `export const content: RiverRoomContent` (`rooms/river/content.ts`) with `prizes` by state (built with `prize(id, x, z)`, 15 coins), `notes` (`note.change.<room>.<state>[.<deed>]`) and `places` (`{ state, key: 'story.place.<room>.<state>[-2]', text, changedNow? }`). `river/index.ts` gathers them into `RIVER_PRIZES` (merged into `PRIZES`), `RIVER_NOTES` (generation/'s note strings) and `RIVER_PLACES` (story/'s place storylets: the `changedNow` line fires for the heir who first sees the change, the other on a later visit). `river/content.test.ts` holds every changed river state to a note and both place lines, each keyed to a state the room has. The note is the base one (`note.change.<room>.<state>`), since generation/ gives a change the heir's strongest deed as its reason, which the state may not list. A state whose deeds are all guardian outcomes (`spared`, `paid`, `slain`: the bridge chain) is reached only through one of them, so it carries a note per deed and no base note.
- **Village landmarks.** The square's first screen shows the family house, the bank and inherited chest on its doorstep, the oak (a `tree` block) and the north road's door; the north road leads straight through the market street to the back alley, where the forest gate (a timber arch on any village door into a `forest` room) stands opposite the market door. `tree` blocks use world's greybox tree; a block with id `well` renders as a round well.
- **NPC spots.** Base states may carry `npcs` for story/ to build. `validateRooms()` keeps each one inside the room, `NPC_CLEARANCE` (2 m) from every door's threshold and arrival point and from every prop, and 0.5 m clear of solid blocks.
- **Bank and inherited chest.** The bank is a marker; loot/ registers its interactable at the prop. The inherited chest emits `chest:opened` with `kind: 'inherited'` once per run; generation/ fills it and sets `inheritedChest.opened`.

## Authoring a variant (generation/)

```ts
// rooms/variants.ts
[chapel.id]: {
	scorched: deriveState(chapel.states.base, {
		label: 'The chapel burned',
		tell: { kind: 'scorched', label: 'tell.scorched' },
		removeProps: ['altar-chest'],
		addBlocks: [{ id: 'beam', kind: 'rubble', x: 0, z: 0, w: 5, d: 0.6, h: 0.5 }],
	}),
},
```

Give blocks an `id` in the base layout if a variant should remove them. `validateRooms()` (unit-tested) checks tells, door links, ids, bounds, gap widths and reachability.

## Debug

`__game.do('enterRoom', id, doorId?)`, `__game.do('reloadRoom')` (rebuild after changing a room's `stateId`), `__game.roomState`, `__game.reveal` (`{ radius, lit }`, the ids glinting now), `__game.world` (`{ room, doors: [{ id, to, tell, blocked }], breakables, gaps, falls }`).

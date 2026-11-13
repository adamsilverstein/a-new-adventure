# settings/ - owner #8

The pause menu and accessibility UI. The store is core's `ctx.settings` (persisted and sanitised there); this folder is UI only.

| | |
|---|---|
| Emits | `game:paused`, `game:resumed`, `fx:sound` `ui-move` (focus moves between controls, tabs or map rooms; audio/ plays open and close itself), `telemetry:export` (Playtest buttons), `screen:opened` / `screen:closed` (Family and Map tabs) |
| Consumes | `settings:changed`, `room:entered`, `cinematic:started` / `cinematic:ended`, `player:died`, `run:started` (minimap) |
| Writes | `ctx.settings.set(patch)`, `ctx.time.speed` (0 while paused), `ctx.kingdom.reset()` (New kingdom, then a page reload) |
| Reads | `ACTIONS`, `DEFAULT_BINDINGS` from `@core/input/bindings`, `ctx.input.held('pause')` and `held('map')`, `navigator.getGamepads()`, the kingdom save and `world/rooms` (Family and Map) |

## Minimap (#193)

[`minimap.ts`](minimap.ts): the Map tab's data (`mapRooms`), drawn small at the top right under the generation. Known rooms within 2 columns and 3 rows of the heir, with bars for links between known rooms. The heir's room is filled and larger. A room changed at the last life's end (`changedInGeneration` is the living heir's generation) has a dashed border and a diamond, so it doesn't read by colour alone. The colour-safe palette swaps both colours. It stays in the top band, clear of the toast column and the spell glyph (#245): the rooms shrink to fit 30% of the width and 45% of the height less the space above it, and below half size it shows fewer rows (down to the heir's own row) instead. With one row either side, the floor is 0.4, so the rooms just north and south, often the changed one, stay on the map longer (#247). Dropping rows still keeps every row out to the nearest room changed at the last life on each side, and the last drop never draws the rooms bigger than the reach-1 map it replaces (#250). That stretch is itself fitted (#251): at each reach it tries both sides, then the nearer side, then none, and takes the first that fits at its floor. The one-row fallback uses whatever scale fits, with no clamp past the box, and hides the map below 0.2 scale. A fresh room left out gets a small arrow just outside the box's top or bottom edge. Debug `__game.minimap.edges` lists them. It refits on resize and on a text-size change. It's redrawn on `room:entered`, shows for 2 s of real time (a hitch counts at most 0.1 s), then fades. The `minimap` setting ("Always show the minimap", in Display, off by default, persisted by core) keeps it up. It's hidden during a cinematic, from `player:died` to `run:started`, and while the menu is open. It's `aria-hidden`, since the Map tab carries the same facts as text. Debug: `__game.minimap` (`visible`, `rooms`, `current`, `fresh`).

## Pausing

- The `pause` action (Esc, P, Start by default) opens a native modal `<dialog>`. Esc always opens and closes it, even if remapped away from pause.
- Paused = `ctx.time.speed = 0`: fixed steps stop, `frame()` keeps running. Core resets the speed from `gameSpeed` on `settings:changed`; this system re-zeroes it after (it is first in the list, but core subscribes earlier).
- Closing the menu does not resume at once: simulation stays frozen until the buttons down on the first frame after closing (the closing press) are released, then their latches are cleared and `game:resumed` fires. Presses latched while the menu was open are dropped on that first frame. A press made after closing is the player's next move and is kept: Space tapped as Esc comes up still dashes, and M opens the map once play resumes (#214). Enter clicks Resume on keydown and A, B and Start close from the pad, and all of them are game bindings, so this keeps the closing press (and anything pressed in the menu) away from the heir. `__game.paused` stays true until then.
- The context menu is suppressed while the menu is open, so binding right click works.

## Settings

Game speed (25-150%), damage taken (0-200%), text size (75-200%), colour-safe palette, screen shake on/off plus strength, controller rumble, volume (master), music and effects volume, and remapping. Every change saves at once.

## Remapping

Per device, each action lists its inputs as buttons (activate one to remove it) plus Add, which captures the next key, mouse button or pad button. Rules ([`remap.ts`](remap.ts), unit-tested):
- An input belongs to one action. Binding one that another action uses moves it, unless it is that action's only input, which is refused with a message.
- An action's last input cannot be removed.
- Esc cancels a capture, as does 6 s with no input.

## Playtest

Export telemetry and Copy telemetry emit `telemetry:export` with `format: 'download' | 'clipboard'`; telemetry/ does the rest.

## New kingdom

The last section, in every build (#18). It shows the generation, heir and bank, and a New kingdom button. Pressing it swaps the button for a warning with Keep this kingdom (where New kingdom was, and focused) and Erase and start over. Erase ignores presses for 0.5 s after the question appears, so a double click, double Enter or double A can't reach it. Keep, B and closing the menu all cancel. Erase calls `kingdom.reset()` with a new seed and reloads the page, which boots a fresh generation 1; settings are a separate key and stay. The flow is [`reset.ts`](reset.ts), DOM-free and unit-tested. No browser `confirm()`.

## Family and Map tabs

The menu has three tabs: Settings, Family and Map (#72). The `map` action (M, Tab, pad Back) opens the menu straight onto Map; pressing it again on Map closes the menu, and from another tab flips to Map. Inside the menu Tab keeps moving focus, so only the other map keys toggle. Left and right arrows on a tab, or LB and RB on a pad, switch tabs. Both tabs are drawn fresh from the save each time they show.

- **Family** ([`family.ts`](family.ts), pure): one card per heir, oldest first: portrait, generation, how they fell (or "on the road now"), coins banked, coins dropped at death (whenever any were), their coins still lying where they fell (from `kingdom.relics`, so recovering a relic updates the card) and coins a later heir picked up (`GenerationRecord.recovered`), rooms they changed (with the tell icon; a change with reason `time` reads "In their time, the X changed", since the heir never did anything there), items found, the heirloom they hid, what they did at each guardian, the seals they broke (`kingdom.seals`) and the river's turn that followed them. Guardians and seals are named by region (#287): "Spared the forest guardian", "Paid the bridge troll's toll", "Broke the river seal". The region comes from the room data (the room holding the `guardian` spawn or the `seal-stone` prop with that id), so settings/ needs nothing from guardian/. A guardian's `deeds` say what each heir did there; from its first deed on, a meeting with no deed reads "Faced". Older memories fall back to the seal broken in that region, then to the last outcome. A river's turn (`kingdom.regionEvents`) dated generation N + 1 sits on heir N's card, like their changes: "After they fell, the river rose over the willow gate and the old ford". Only rooms the family has visited are named, as on the map; with none, it just says the river rose. It reads `GenerationRecord.changes` / `finds` when present and falls back to what an M1 save holds (rooms changed in generation N + 1 are heir N's doing; finds by generation). Cards are focusable so a pad can scroll the list.
- **Portraits** are painted (#238, D41): [`portraits.ts`](portraits.ts) swaps each card's flat SVG placeholder (drawn from `HeirLook`; age greys the hair) for a head-and-shoulders `buildPortrait(look, 'bust')` in the painted set-piece look, 56 px square, scaled up crisp. They render only when the Family tab opens, one per frame, and are cached per look, so reopening the tab paints nothing new. The painter loads on first use in the same chunk as the generation card and chest (`@art/look`). Without a renderer, or if the chunk fails to load, the placeholders stay. `familyPortraits` (debug) reports `{ painted, cached }`.
- **Map** ([`mapgrid.ts`](mapgrid.ts), pure): visited rooms plus the current one, never unvisited rooms, placed on `RoomDef.map` cells. Rooms without an authored cell are placed one step through the door wall from a placed neighbour, which is only approximate for the village loop. Changed rooms show their tell icon (one shape per tell kind, dashed border), relics a sack, an unopened ancestor chest a crest, and the current room a dot and a heavy border (`aria-current="location"`). Each region's rows sit on a named band (#287): the river at the top, the forest, then the village (`mapBands`; regions keep to rows of their own, and if two ever shared a row there would be no bands). A band's name is the band's child and sticks to the top of the panel while its band scrolls, stopping at the band's end. The bands are `aria-hidden`; each room's label names its region instead ("Toll house, the river"). A room the river's turn changed says so: "The river rose in generation 5". The colour-safe palette turns the forest band amber. Empty rows and columns shrink to a gap. Each room is a button with the full description as its label, also shown under the map when focused. The d-pad walks the map by direction.

Fixtures: [`fixtures.ts`](fixtures.ts) `threeGenerations()` is a three-generation save used by the unit and Playwright tests, and `twoRegions()` carries it two generations on into the river (a toll paid, the river seal broken, one flood).

## Gamepad navigation

Fixed menu buttons, independent of game bindings ([`padnav.ts`](padnav.ts)): the menu opens with Resume focused. D-pad or left stick up and down move through Resume and the current tab's items, never the tab row (held directions repeat). Left and right switch tabs, landing on the tab's first item (Resume, the first heir, the heir's room), except on a slider, where they adjust it, along a row of buttons, where they move along it first (and stop at the ends of the New kingdom question, so it is never cancelled by a sideways press), and on the map, where they walk it and switch tab only past its edge. LB and RB always switch tabs. A activates, B steps out of the New kingdom question or closes, Start closes, Back toggles the map. Keyboard matches: Resume comes before the tab row in Tab order, and the arrow keys drive the same commands as the d-pad anywhere except a slider, a focused tab (left and right switch tabs there, #120) and the map, which keep their own arrow handling (#211). The footer lists the controls (from the live bindings) and the menu keys for the last device used: the input device when the menu opens, then gamepad on a pad command and keyboard on a key or click in the menu (#211). While the pad drives focus the dialog has `data-input="pad"`, which shows the focus ring on `:focus` too (Chrome may not match `:focus-visible` for programmatic focus after a mouse click).

Debug: `__game.paused`, `__game.menuTab`, `__game.do('openMenu', 'family' | 'map')`, `__game.do('closeMenu')`, `__game.do('setSettings', { gameSpeed: 0.5 })`.

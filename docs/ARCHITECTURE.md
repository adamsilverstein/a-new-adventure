# Architecture

*A New Adventure*: Vite + TypeScript (strict) + Three.js + Rapier. M1 followed [13-prototype-brief.md](../planning/game-design/13-prototype-brief.md); M2 (the village and forest slice) follows [14-m2-brief.md](../planning/game-design/14-m2-brief.md).

The layout exists for one reason: ten agents build systems **in parallel**, each in its own worktree. Every feature lives in its own folder and talks to the others only through core.

```mermaid
flowchart LR
    subgraph core["src/core (shared, rarely edited)"]
        loop[Fixed loop + GameTime] --- bus[EventBus + events.ts]
        bus --- ctx[GameContext]
        ctx --- kingdom[KingdomStore] & input[Input] & settings[SettingsStore] & entities[Entities registry]
    end
    subgraph systems["src/systems (one folder per owner)"]
        settingsS[settings] --> telemetry --> generation --> magic --> world --> player --> enemies --> guardian --> combat --> loot --> story --> juice --> audio --> camera --> touch --> hud
    end
    art["src/art (shared library)"]
    systems -- "init(ctx), update(dt), frame()" --> core
    systems -- "@art/..." --> art
    art -- "@core/... and three only" --> core
```

## Ownership

| Issue | Folder(s) | What |
|---|---|---|
| [#1](https://github.com/adamsilverstein/a-new-adventure/issues/1) | `src/core/`, `src/systems/index.ts`, tooling, CI | Scaffold |
| [#2](https://github.com/adamsilverstein/a-new-adventure/issues/2) | `src/systems/player/`, `src/systems/camera/`, `src/core/input/bindings.ts` | Heir controller, camera, default bindings |
| [#3](https://github.com/adamsilverstein/a-new-adventure/issues/3) | `src/systems/juice/` | Hit-stop, shake, debris, sfx, rumble, scuffs |
| [#4](https://github.com/adamsilverstein/a-new-adventure/issues/4) | `src/systems/world/` (incl. `rooms/`) | Rooms, doors, onboarding, breakables, chests |
| [#5](https://github.com/adamsilverstein/a-new-adventure/issues/5) | `src/systems/enemies/`, `src/systems/combat/` | Enemy AI; hit resolution, hearts, death |
| [#6](https://github.com/adamsilverstein/a-new-adventure/issues/6) | `src/systems/loot/` | Coins, pouch, bank, relics |
| [#7](https://github.com/adamsilverstein/a-new-adventure/issues/7) | `src/systems/generation/` | Run lifecycle, heir handoff, room state changes, inherited chest |
| [#8](https://github.com/adamsilverstein/a-new-adventure/issues/8) | `src/systems/hud/`, `src/systems/settings/` | HUD, accessibility UI |
| [#9](https://github.com/adamsilverstein/a-new-adventure/issues/9) | `src/systems/telemetry/` | Run telemetry |
| [#10](https://github.com/adamsilverstein/a-new-adventure/issues/10) | `art-spike/` | Art-pipeline spike |
| [#11](https://github.com/adamsilverstein/a-new-adventure/issues/11) | `docs/playtest/` | Playtest kit |

M2 adds these, with M2 issues taking over the M1 folders they change (see the task table in the brief):

| Issue | Folder(s) | What |
|---|---|---|
| [#50](https://github.com/adamsilverstein/a-new-adventure/issues/50) | `src/core/{events,types,kingdom,settings}.ts`, `src/core/input/bindings.ts`, `src/systems/index.ts`, `eslint.config.js`, `src/systems/world/rooms/{types,index}.ts`, stubs | M2 contracts |
| [#51](https://github.com/adamsilverstein/a-new-adventure/issues/51) | `src/art/` (new, shared library) | Palette, materials, lighting, the parametric heir, kit pieces |
| [#52](https://github.com/adamsilverstein/a-new-adventure/issues/52), [#66](https://github.com/adamsilverstein/a-new-adventure/issues/66), [#67](https://github.com/adamsilverstein/a-new-adventure/issues/67) | `src/systems/audio/` (new) | AudioContext, mixer buses, every sound cue, music |
| [#56](https://github.com/adamsilverstein/a-new-adventure/issues/56), [#64](https://github.com/adamsilverstein/a-new-adventure/issues/64) | `src/systems/magic/` (new) | Item catalogue, stacking, `HeirMods`, shrine offer, spells; sole writer of `kingdom.items` and `.finds` |
| [#58](https://github.com/adamsilverstein/a-new-adventure/issues/58), [#68](https://github.com/adamsilverstein/a-new-adventure/issues/68) | `src/systems/story/` (new) | Storylets, village witnesses, barks, chronicle lines |
| [#65](https://github.com/adamsilverstein/a-new-adventure/issues/65), [#71](https://github.com/adamsilverstein/a-new-adventure/issues/71) | `src/systems/guardian/` (new) | The seal guardian, its memory, the seal stone; writes `kingdom.guardians` and `.seals` |
| [#588](https://github.com/adamsilverstein/a-new-adventure/issues/588) | `src/systems/surprises/` (new) | One event in each life that isn't on the map |
| [#53](https://github.com/adamsilverstein/a-new-adventure/issues/53), [#54](https://github.com/adamsilverstein/a-new-adventure/issues/54), [#61](https://github.com/adamsilverstein/a-new-adventure/issues/61), [#62](https://github.com/adamsilverstein/a-new-adventure/issues/62) | `src/systems/world/rooms/forest/` (one file per room, sets A and B in `forest/index.ts`) | Forest rooms and their states |

The mobile plan (#367) adds:

| Issue | Folder(s) | What |
|---|---|---|
| [#424](https://github.com/adamsilverstein/a-new-adventure/issues/424) | `src/systems/touch/` (new) | The on-screen stick and the Attack, Dash, Cast and Use buttons for phones and tablets |
| [#425](https://github.com/adamsilverstein/a-new-adventure/issues/425) | `src/systems/touch/` | The Pause and Map buttons, and a tap on the field to pass a card or skip a cinematic |
| [#580](https://github.com/adamsilverstein/a-new-adventure/issues/580) | `src/systems/title/` (new), `src/art/ui/` (new) | The title screen; the interface's fonts, colours and cloth patterns |
| [#588](https://github.com/adamsilverstein/a-new-adventure/issues/588) | `src/systems/ebb/` (new), `src/art/kit/river/ebb/` | The river draws back: a drained river, a wreck and a wave |
| [#779](https://github.com/adamsilverstein/a-new-adventure/issues/779) | `src/systems/deep/` (new) | Something under the jetty, before the family meets Old Tollan |

Each system folder has a `README.md` with its contract: events emitted and consumed, context fields read and written. **Read the READMEs of the systems you talk to.**

## Conventions

1. **Edit only your folder.** No imports between systems; ESLint (`ana/no-cross-system-imports`) fails the build. The one exception is `src/systems/world/rooms/`, the shared room data. `src/art/` is a shared library outside the systems: any system may import it as `@art/...`, and it imports only `three` and `@core` (`ana/art-imports`).
2. **Talk through core:** events (`ctx.bus`), the entity registry (`ctx.entities`), per-run state (`ctx.run`) and the save (`ctx.kingdom`).
3. **Shared files** (`src/core/**`, `src/systems/index.ts`): avoid. If you must, make an additive one-line change (a new event at the end of its section, a new optional field) and call it out in the PR. Need persistence? Use `ctx.kingdom.slice('<your id>', init)` instead of changing `KingdomSave`. Need a debug value? `ctx.debug.expose()`. Need strings? `registerStrings()`.
4. **Requests, not effects.** Attacks are `player:attack` / `enemy:attack` requests; combat/ resolves them and emits the outcome. Feel is `fx:*` requests; juice/ decides how it looks.
5. **Determinism:** randomness from `ctx.rng.fork('<your id>')`, gameplay in `update(dt)` (fixed 60 Hz, scaled), visuals that must move during hit-stop in `frame(alpha, realDt)`.
6. Text through `t()` (`@core/strings`). Never colour alone for information. Units are metres, Y up, +Z towards the camera.
7. Import core as `@core/...` and art as `@art/...`.
8. **Saves grow, never break.** New `KingdomSave` fields are additive and filled from `newKingdom()` on load. Default any nested field an older save may lack (for example `heir.look`).

## Core

| Module | Purpose |
|---|---|
| `context.ts` | `GameSystem` (`id`, `init(ctx)`, `update?(dt)`, `frame?(alpha, realDt)`, `draw?(realDt)`, `dispose?()`) and `GameContext` |
| `loop.ts` | Fixed 60 Hz loop. Time scale = `settings.gameSpeed`; `ctx.time.hitStop(frames)` freezes simulation while `frame()` keeps running |
| `bus.ts`, `events.ts` | Typed synchronous event bus; handlers run in system-list order. Recent events in `bus.log` |
| `kingdom.ts` | The save: one per kingdom in localStorage (`ana:kingdom:<id>`). Each write counts up `rev`; `save()` does nothing in a tab once storage holds a newer `rev` than its own, and sends `kingdom:stale` (see Two tabs below) |
| `entities.ts` | `PlayerHandle`, `Damageable`, `Interactable` registries, `RunState` |
| `input/` | Actions, not keys (M2 adds `cast`: Q, V, middle click, LB; and `map`: M, Tab, Back/Select, which moved off `pause`). Keyboard, mouse and gamepad, remappable through settings. Presses are counted from key and mouse events and handed out one per fixed step, so two taps inside one frame are two presses (at most two wait per action); gamepad buttons are polled once per frame |
| `input/` touch | A third device beside keyboard and gamepad (#423). On-screen controls call `ctx.input.touch`; see Touch input below |
| `settings.ts` | Persisted settings (`ana:settings`), emits `settings:changed`. `volume` is the master; `musicVolume` and `sfxVolume` (M2) scale audio/'s buses |
| `physics.ts` | Rapier world (gravity -20), stepped after systems each fixed step. `Layer` + `groups()` for collision filtering |
| `renderer.ts` | Scene, camera, the lights from `@art/lighting`, WebGL renderer. `draw(realDt)` draws the frame with its light and air (`@art/look/sky`, #573), straight to the screen where the browser can't draw into 16-bit colour |
| `quality.ts` | The quality step (#460): `QualityGovernor` watches the 75th percentile of frame times over a 120-frame window and steps down six rungs: pixel ratio (2, 1.5, 1) and how much of the atmosphere is drawn (`full`, `glow`, `plain`) in turn, the sun's shadows last, after waiting out the first 120 frames of a boot. A phone (`bootDevice` is `touch`) steps once a quarter of its frames run over 20 ms; a desktop past 21.5 ms, and tries its first rung again if the last seems no faster, staying there only while that holds; a phone starts three rungs down. A desktop starts one down (1.5 pixels a point, the whole painted light) and has to earn the first rung: nineteen frames in twenty on time for 10 s. It loses it for the session once it runs late, or a third slower than the rung below did. No rung steps up until `calm.ts` has seen two quiet seconds. A step changes values and never builds a shader; mist, shafts, glow and shadows fade over a second (`art/look/fades.ts`), except from `do('setQuality', level)`, which is at once unless its second argument is `true`. The last rung has another light, so it comes and goes as the heir walks through a door, or at once if the 75th percentile is over 40 ms. Back up after 10 s of frames on time, and never again to a level that failed within 15 s of being retried. Sends `quality:changed`; `__game.quality` reads the level. `?quality=auto` or `?quality=0..5`; the Playwright build holds 0 unless asked |
| `calm.ts` | `watchCalm`: whether nothing is going on that a change of picture would disturb. No living enemy in the room, no guardian fighting or kneeling, no surprise on its way or under way, no cutscene or generation card, and an heir who can move |
| `danger.ts` | `dangerLevel(save)` (#569): 0 to 3 from broken seals and major items, never from generations. enemies/ adds spawns by it (`world/rooms/danger.ts`), story/ hints at it, telemetry/ records it. Worked out from the save, not stored; enemies/ saves the level this heir met each room at. `isAdded(id)` tells an added enemy, for loot/ and generation/ |
| `rng.ts`, `strings.ts`, `options.ts`, `debug.ts` | Seeded RNG, string table, URL options, `window.__game` |
| `screen.ts` | `keepOnScreen`: slides a world-anchored label's anchor so the whole label stays inside the overlay (#339). hud/ (bubbles, interact prompt) and loot/ (float text) use it |

### Touch input

`ctx.input.touch` is the way in for on-screen controls. Nothing in core draws one. touch/ (#424) draws the stick and the four action buttons.

| Call | Does |
|---|---|
| `move(x, y)` | Sets the stick, screen-up negative y. `move()` prefers it to the pad and the keys while it is not zero. (0, 0) lets go |
| `press(action, id?)`, `release(action, id?)` | Holds an action. `id` (the pointer id) tells two fingers on one action apart |
| `tap(action)` | A press and release at once |
| `releaseAll()` | Lets go of the stick and every hold |

- Presses take the key path, so they have a key's edges: a tap shorter than a frame reports `pressed`, and two taps inside one frame are two presses.
- `input.device` and `input:device` are `keyboard`, `gamepad` or `touch`. The first touch makes it `touch`; a key, mouse or pad press takes it back.
- At boot it is `touch` where a finger is the only pointer (`bootDevice`, #426): `(pointer: coarse)` with no `(any-pointer: fine)` and no `(any-hover: hover)`. So a phone opens with its on-screen controls and touch hints, and a laptop with a touch screen opens as the keyboard. No `input:device` is sent for it: it is set before any system starts.
- hud/ and settings/ read `input.device` for their hints: key caps, pad buttons, or on touch the glyph of the on-screen control, from `@art/glyphs`, which touch/ draws its buttons from too (#426).
- A control calls `touch` from its own pointer events. `Input` listens only to know when the last finger lifts, and then (or when the window loses focus) releases everything touch holds, so a control hidden or removed under a finger can't stick.
- Mouse events a browser makes of a touch are ignored, so a tap never clicks `Mouse0`. A touch on the canvas is cancelled outright. A system with a mouse listener of its own asks `input.fromTouch(event)` (settings/'s rebinding, #425).
- Landscape only: on a device that boots as `touch`, settings/ covers the page with a card and pauses while it is held upright (#428, `settings/README.md`).
- Edge to edge (#429): `index.html` has `viewport-fit=cover`, so the canvas runs under a phone's notch and home indicator, and names the insets `--safe-top`, `--safe-right`, `--safe-bottom` and `--safe-left` (from `env(safe-area-inset-*)`). hud/, touch/, the minimap and settings/'s dialogs keep inside them; the card's veil alone reaches the edges. A test sets the variables, since no desktop browser reports a notch.
- `index.html` sets `touch-action: none` on the whole page: no pinch or double-tap zoom anywhere, menus included (text scale is the way to bigger text). A scroll area still pans. `user-select: none` covers everything in `#game` and `#overlay` but text fields.

`t()` also turns "in the {place}" (or "our", "my", and a leading "In") into the room's own preposition, "at the weir" or "on the ruined bridge", from the table world/ registers with `registerPrepositions()` (`world/rooms/prepositions.ts`, #340). This bends rule 3: it changes every string, not one line, and puts English grammar in the string table. It was kept for M3a because one swap fixed some fifty lines and covers new ones; an explicit place token (`{lastPlaceIn}`) is the localisable way if that matters later. The same pass drops "the" before a place that takes no article and gives its name as registered, "on Heron island" or "on Market street", from `NO_ARTICLE_ROOMS` via `registerNoArticle()` (#380).

## Event catalogue

Defined in [`src/core/events.ts`](../src/core/events.ts) with payload types. Owner = the system that emits it.

| Group | Events | Emitted by |
|---|---|---|
| Run | `run:started`, `run:ended`, `generation:started` | generation |
| Coming home | `home:offered`, `home:asked`, `home:answered`, `home:fire` | generation |
| The family shield | `gift:blocked` | combat |
| Bank requests | `bank:request` | anyone; loot consumes |
| Intro | `intro:finished` | hud |
| Player | `player:spawned`, `player:attack`, `player:dash`, `player:dash-ended`, `player:interact` | player |
| Damage | `combat:hit`, `player:damaged`, `player:healed`, `player:died`, `enemy:hit`, `enemy:died`, `breakable:smashed` | combat |
| Enemies | `enemy:spawned`, `enemy:alarmed`, `enemy:telegraph`, `enemy:attack`, `enemy:projectile` | enemies |
| World | `room:entered`, `room:exited`, `door:opened`, `chest:opened`, `wall:broken`, `player:fell` | world (and magic/ for `chest:opened` with `kind: 'shrine'`, generation/ for `kind: 'stash'`) |
| Pointer | `goal:point` | settings (a request; world/ draws the star) |
| The doorstep | `doorstep:stage` (what a new life's first moments are about: the chest, its letter, the line after it) | hud |
| The doorstep | `chest:passed` (the heir left the square with the family's chest shut) | world |
| Loot | `loot:dropped`, `loot:picked`, `loot:banked`, `relic:dropped`, `relic:recovered` | loot |
| Inheritance | `item:granted` | whichever system grants it: generation (inherited chest, stash), magic (chest, shrine); magic records every grant |
| Inheritance | `note:shown` | generation |
| Generation (M2) | `room:changed`, `stash:opened` | generation |
| Cast | `player:cast` | player |
| Magic | `magic:changed`, `spell:cast`, `spell:attack` | magic |
| Guardian and seal | `guardian:encountered`, `guardian:fighting`, `guardian:hunting`, `guardian:struck`, `trees:shake` (a request; world/ shakes them), `guardian:yielded`, `guardian:resolved`, `seal:broken` | guardian |
| Story | `storylet:fired`, `bark:show`, `bark:hide`, `npc:talked` | story |
| Cinematics | `cinematic:request` (anyone), `cinematic:started`, `cinematic:ended` | camera |
| Sound requests | `fx:sound` | anyone; audio consumes |
| Sound state | `audio:waiting`, `audio:music-failed` | audio (hud/ shows a pad player the sound hint; telemetry/ records a music load that failed) |
| Heal requests | `heal:request` | anyone; combat consumes (magic/'s willow band on a cleared room) |
| Screens | `screen:opened`, `screen:closed` | settings |
| Title | `title:closed` (play may begin), `menu:request` (open the pause menu on a tab) | title (core/ and generation/ wait for the first, settings/ answers the second) |
| Feel requests | `fx:impact`, `fx:shake`, `fx:rumble`, `fx:hitstop`, `fx:puff` | anyone; juice consumes |
| Shell | `settings:changed`, `input:device`, `game:ready`, `game:paused`, `game:resumed`, `kingdom:saved`, `kingdom:reset`, `kingdom:stale`, `quality:changed` | core (paused/resumed: settings) |

Lifecycle: `game:ready` -> `generation:started` -> `room:changed` (one per changed room) -> `run:started` -> `magic:changed` -> `room:entered` ... `player:died` -> `relic:dropped` -> (2 s) `run:ended` -> `generation:started` -> `run:started`. An heir who stays home (#589) goes `home:asked` -> `home:answered` -> `bank:request` -> `home:fire` -> `run:ended` (cause `banked`), then on as after a death.

Requests, as in M1: `player:cast` is a request magic/ may refuse (cooldown); `spell:attack` is resolved by combat/ like `player:attack`; `cinematic:request` is played by camera/, and player/ drops control between `cinematic:started` and `cinematic:ended`; with the optional `skipAfterMs`, an attack, interact or dash press after that time skips to the camera's return (pause never skips).

Changed payloads in M2 (additive): `item:granted.source` adds `'shrine' | 'stash'` and an optional `stack` (copies now owned); `chest:opened.kind` adds `'shrine' | 'stash'`.

## World-state (`KingdomSave`)

```ts
{
  version: 1, kingdomId, seed,
  generation,                          // 1-based
  heir: { name, generation, look? },   // look (HeirLook) from M2; absent in M1 saves
  rooms: { [roomId]: { stateId, changedInGeneration, visited, firstVisitedIn?, cleared: propId[], scuffs: Scuff[] } },
  bank,                                // banked coins
  inheritedChest: { itemId, note: { text, short?, author } | null, opened },
  gift?: { kind: 'shield', tier, left, from },   // from an heir who came home; replaced or removed at every handoff (generation/, combat/)
  relics: [{ id, roomId, position, coins, generation, heirName }],
  items: string[],                     // distinct item ids the family owns; copies are counted from finds (magic/)
  finds: [{ itemId, generation, heirName, roomId, source }],          // every find, in order (magic/)
  stashes: [{ id, roomId, propId, itemId, position, hiddenBy: { name, generation, look }, opensFrom, opened }],  // ancestor chests (generation/)
  guardians: { [guardianId]: { met: number[], fought, spared, slain, lastOutcome, disposition } },  // (guardian/)
  seals: { [sealId]: { broken, generation, heirName, outcome } },    // (guardian/)
  history: [{ generation, heirName, cause, roomId, coinsBanked, coinsLost, look?, changes?: [{ roomId, from, to, reason }], finds?: itemId[], gift?: { tier, to } }],
  systems: { [systemId]: unknown },    // private per-system slices
}
```

Shared value types for these live in `@core/types`: `ChangeReason`, `HeirLook`, `HeirAge`, `ItemSource`, `GuardianDisposition`, `GuardianOutcome`, `HeirMods` (with `noMods()` for a family with no items). Private state (storylets fired, shrine offers, music position) goes in `ctx.kingdom.slice()`, not here. The version stays 1: an M1 save loads and gains the new fields empty.

**Two tabs on one kingdom (#406).** Every tab holds the whole save and writes all of it, so an old tab must not write. `KingdomStore` stamps each write with `rev`, one more than the last. Before a write it reads the stored `rev`: if that is past the tab's own, another tab has saved since, and `save()` returns without writing or sending `kingdom:saved`. Systems need do nothing; their hide saves are covered. The tab is stale from then on and can't catch up. Core sends `kingdom:stale` once, at the first refused save or as soon as the other tab's write is heard (the window's `storage` event, and `pageshow` for a page back from the back-forward cache). settings/ answers it with a notice over the paused game whose one button reloads into the newer save; core never reloads by itself. So of two tabs, the one that saved last plays and the other waits behind the notice. A `save()` of exactly what storage holds writes nothing, so a tab that only opens a kingdom (a boot saves it twice unchanged) leaves the other tabs alone until something in it changes. `reset()` (New kingdom, `?fresh=1`) is the one write an old tab may make: it stores the new kingdom at once with a `rev` past every save so far, which makes every other tab the old one. A save without `rev` reads as 0, and so does a stored save this build can't load.

Per-run, unsaved state is `ctx.run`: `runId`, `pouch`, `hearts`, `maxHearts`, `roomsVisited`, `runsThisSession`. Core resets it in place on `run:started`.

## Rooms

Typed data in [`src/systems/world/rooms/`](../src/systems/world/rooms/types.ts): a `RoomDef` has a size, doors (each linking to a door in another room), and `states` - `base` plus any per-generation variants. A non-base state must have a door `tell` (`collapsed-floor`, `flooded`, `opened-wall`, ...). generation/ writes `kingdom.rooms[id].stateId`; world/ builds that state and shows the tell on doors leading in. `validateRooms()` is unit-tested.

M2 room fields: `area: 'forest'`; `map` (grid cell for the map screen, x east and y south, forest at negative y); prop kinds `bramble`, `rotten-log`, `shrine`, `stash-chest`, `seal-stone`; block kind `tree`; spawn kinds `swarm` (with `count`) and `guardian`; door tell `cleared`; and on states `from` (states it may follow, default `['base']`), `deeds` (the `ChangeReason`s that favour it) and `npcs` (`NpcDef`, built by story/). `deriveState()` carries all three. world/ does not yet render the new prop and block kinds; their owners add them.

The forest is fifteen rooms through a north gate in the back alley. Two branches split at woodcutter-camp and meet at thorn-maze; woodcutter-camp's shortcut back to forest-edge is blocked in base on both sides:

```mermaid
flowchart TB
    BA[back-alley] --> FE[forest-edge] --> BP[bramble-path] --> EH[ember-hollow] --> MB[mossy-bridge] --> WC[woodcutter-camp]
    WC -. shortcut .-> FE
    WC --> FO[fallen-oak] --> SH[swarm-hive] --> MR[mushroom-ring] --> TM[thorn-maze]
    WC --> HB[hunter-blind] --> SP[sunken-path] --> OS[old-shrine] --> TM
    TM --> SA[stag-approach] --> GG[guardian-glade] --> SS[seal-stone]
```

## Testing

```sh
nvm use && npm ci
npm run dev          # http://localhost:5173/?seed=1&skipIntro=1
npm run typecheck && npm run lint && npm test
npm run e2e          # builds with VITE_E2E=1, serves dist-e2e with vite preview, runs Playwright (chromium)
```

Parallel worktrees: locally the preview port is derived from the worktree path (4200-4999), so each worktree gets its own server; CI uses 4173. Override with `E2E_PORT=4321 npm run e2e`. Playwright never reuses an existing server, so a port clash fails loudly instead of testing another branch's build.

URL options: `?seed=` (RNG), `?skipIntro=1` (no title, no generation card), `?title=0` (no title only), `?kingdom=` (save slot), `?fresh=1` (wipe save), `?room=` (start room), `?renderer=none`, `?debug=1`, `?quality=` (`auto` or a level, 0 to 5), `?resume=` (whether a reload comes back to the same room: on for players, off in the e2e build unless asked). **Test-only:** they work under `npm run dev` and in the e2e build (`npm run build:e2e`, which sets `VITE_E2E=1` and outputs to `dist-e2e/`). The release build (`npm run build`) ignores all of them, so a shared link can never wipe or swap a player's kingdom. Don't add a URL flag that bypasses `parseOptions`.

`window.__game` exposes live values: `ready`, `seed`, `tick`, `currentRoom`, `roomState`, `generation`, `heir`, `playerPosition`, `pouch`, `bank`, `hearts`, `settings`, `kingdom`, `staleSave`, `run`, `events` (recent event names), `telemetry`, `quality`, plus `ctx`, `bus`, `step(n)`, `emit(type, payload)`, `press(action, down)`, `move(x, y)`, `state()` and `do(action, ...args)` (`enterRoom`, `damagePlayer`, `bank`, `nextGeneration`, `setSettings`). Add yours with `ctx.debug.expose()` / `ctx.debug.action()`.

Put unit tests next to code (`*.test.ts`) and e2e specs in `e2e/<system>.spec.ts` (one file per system to avoid conflicts). Use a unique `?kingdom=` per test with `fresh=1`. A test fails if any frame of the game failed while it ran (`Frame failed` in the console), whatever else it checks.

CI (`.github/workflows/ci.yml`) runs typecheck, lint, unit tests and build in one job and e2e in twelve Playwright shards side by side, on demand, not on every push: add the `run-ci` label to a PR, or `gh workflow run ci.yml --ref <branch>`. The shards are split by time, with weights in the workflow: when one gets slow, `npm run shards -- refresh` works them out again from the last runs on main. Run the same checks locally while developing.

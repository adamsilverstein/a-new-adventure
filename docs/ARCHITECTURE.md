# Architecture

M1 prototype of *A New Adventure*: Vite + TypeScript (strict) + Three.js + Rapier. The brief is [13-prototype-brief.md](../planning/game-design/13-prototype-brief.md).

The layout exists for one reason: ten agents build systems **in parallel**, each in its own worktree. Every feature lives in its own folder and talks to the others only through core.

```mermaid
flowchart LR
    subgraph core["src/core (shared, rarely edited)"]
        loop[Fixed loop + GameTime] --- bus[EventBus + events.ts]
        bus --- ctx[GameContext]
        ctx --- kingdom[KingdomStore] & input[Input] & settings[SettingsStore] & entities[Entities registry]
    end
    subgraph systems["src/systems (one folder per owner)"]
        settingsS[settings] --> telemetry --> generation --> world --> player --> enemies --> combat --> loot --> juice --> camera --> hud
    end
    systems -- "init(ctx), update(dt), frame()" --> core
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

Each system folder has a `README.md` with its contract: events emitted and consumed, context fields read and written. **Read the READMEs of the systems you talk to.**

## Conventions

1. **Edit only your folder.** No imports between systems; ESLint (`ana/no-cross-system-imports`) fails the build. The one exception is `src/systems/world/rooms/`, the shared room data.
2. **Talk through core:** events (`ctx.bus`), the entity registry (`ctx.entities`), per-run state (`ctx.run`) and the save (`ctx.kingdom`).
3. **Shared files** (`src/core/**`, `src/systems/index.ts`): avoid. If you must, make an additive one-line change (a new event at the end of its section, a new optional field) and call it out in the PR. Need persistence? Use `ctx.kingdom.slice('<your id>', init)` instead of changing `KingdomSave`. Need a debug value? `ctx.debug.expose()`. Need strings? `registerStrings()`.
4. **Requests, not effects.** Attacks are `player:attack` / `enemy:attack` requests; combat/ resolves them and emits the outcome. Feel is `fx:*` requests; juice/ decides how it looks.
5. **Determinism:** randomness from `ctx.rng.fork('<your id>')`, gameplay in `update(dt)` (fixed 60 Hz, scaled), visuals that must move during hit-stop in `frame(alpha, realDt)`.
6. Text through `t()` (`@core/strings`). Never colour alone for information. Units are metres, Y up, +Z towards the camera.
7. Import core as `@core/...`.

## Core

| Module | Purpose |
|---|---|
| `context.ts` | `GameSystem` (`id`, `init(ctx)`, `update?(dt)`, `frame?(alpha, realDt)`, `dispose?()`) and `GameContext` |
| `loop.ts` | Fixed 60 Hz loop. Time scale = `settings.gameSpeed`; `ctx.time.hitStop(frames)` freezes simulation while `frame()` keeps running |
| `bus.ts`, `events.ts` | Typed synchronous event bus; handlers run in system-list order. Recent events in `bus.log` |
| `kingdom.ts` | The save: one per kingdom in localStorage (`ana:kingdom:<id>`) |
| `entities.ts` | `PlayerHandle`, `Damageable`, `Interactable` registries, `RunState` |
| `input/` | Actions, not keys. Keyboard, mouse and gamepad, remappable through settings. Taps are latched per fixed step |
| `settings.ts` | Persisted settings (`ana:settings`), emits `settings:changed` |
| `physics.ts` | Rapier world (gravity -20), stepped after systems each fixed step. `Layer` + `groups()` for collision filtering |
| `renderer.ts` | Scene, camera, greybox lights, WebGL renderer |
| `rng.ts`, `strings.ts`, `options.ts`, `debug.ts` | Seeded RNG, string table, URL options, `window.__game` |

## Event catalogue

Defined in [`src/core/events.ts`](../src/core/events.ts) with payload types. Owner = the system that emits it.

| Group | Events | Emitted by |
|---|---|---|
| Run | `run:started`, `run:ended`, `generation:started` | generation |
| Intro | `intro:finished` | hud |
| Player | `player:spawned`, `player:attack`, `player:dash`, `player:dash-ended`, `player:interact` | player |
| Damage | `combat:hit`, `player:damaged`, `player:healed`, `player:died`, `enemy:hit`, `enemy:died`, `breakable:smashed` | combat |
| Enemies | `enemy:spawned`, `enemy:telegraph`, `enemy:attack`, `enemy:projectile` | enemies |
| World | `room:entered`, `room:exited`, `door:opened`, `chest:opened`, `wall:broken` | world |
| Loot | `loot:dropped`, `loot:picked`, `loot:banked`, `relic:dropped`, `relic:recovered` | loot |
| Inheritance | `item:granted`, `note:shown` | generation |
| Feel requests | `fx:impact`, `fx:shake`, `fx:rumble`, `fx:hitstop` | anyone; juice consumes |
| Shell | `settings:changed`, `input:device`, `game:ready`, `game:paused`, `game:resumed`, `kingdom:saved`, `kingdom:reset` | core (paused/resumed: settings) |

Lifecycle: `game:ready` -> `generation:started` -> `run:started` -> `room:entered` ... `player:died` -> `relic:dropped` -> (2 s) `run:ended` -> `generation:started` -> `run:started`.

## World-state (`KingdomSave`)

```ts
{
  version: 1, kingdomId, seed,
  generation,                          // 1-based
  heir: { name, generation },
  rooms: { [roomId]: { stateId, changedInGeneration, visited, cleared: propId[], scuffs: Scuff[] } },
  bank,                                // banked coins
  inheritedChest: { itemId, note: { text, author } | null, opened },
  relics: [{ id, roomId, position, coins, generation, heirName }],
  items: string[],                     // family magic items
  history: [{ generation, heirName, cause, roomId, coinsBanked, coinsLost }],
  systems: { [systemId]: unknown },    // private per-system slices
}
```

Per-run, unsaved state is `ctx.run`: `runId`, `pouch`, `hearts`, `maxHearts`, `roomsVisited`, `runsThisSession`. Core resets it in place on `run:started`.

## Rooms

Typed data in [`src/systems/world/rooms/`](../src/systems/world/rooms/types.ts): a `RoomDef` has a size, doors (each linking to a door in another room), and `states` - `base` plus any per-generation variants. A non-base state must have a door `tell` (`collapsed-floor`, `flooded`, `opened-wall`, ...). generation/ writes `kingdom.rooms[id].stateId`; world/ builds that state and shows the tell on doors leading in. `validateRooms()` is unit-tested.

## Testing

```sh
nvm use && npm ci
npm run dev          # http://localhost:5173/?seed=1&skipIntro=1
npm run typecheck && npm run lint && npm test
npm run e2e          # builds with VITE_E2E=1, serves dist-e2e with vite preview, runs Playwright (chromium)
```

Parallel worktrees: locally the preview port is derived from the worktree path (4200-4999), so each worktree gets its own server; CI uses 4173. Override with `E2E_PORT=4321 npm run e2e`. Playwright never reuses an existing server, so a port clash fails loudly instead of testing another branch's build.

URL options: `?seed=` (RNG), `?skipIntro=1`, `?kingdom=` (save slot), `?fresh=1` (wipe save), `?room=` (start room), `?renderer=none`, `?debug=1`. **Test-only:** they work under `npm run dev` and in the e2e build (`npm run build:e2e`, which sets `VITE_E2E=1` and outputs to `dist-e2e/`). The release build (`npm run build`) ignores all of them, so a shared link can never wipe or swap a player's kingdom. Don't add a URL flag that bypasses `parseOptions`.

`window.__game` exposes live values: `ready`, `seed`, `tick`, `currentRoom`, `roomState`, `generation`, `heir`, `playerPosition`, `pouch`, `bank`, `hearts`, `settings`, `kingdom`, `run`, `events` (recent event names), `telemetry`, plus `ctx`, `bus`, `step(n)`, `emit(type, payload)`, `press(action, down)`, `move(x, y)`, `state()` and `do(action, ...args)` (`enterRoom`, `damagePlayer`, `bank`, `nextGeneration`, `setSettings`). Add yours with `ctx.debug.expose()` / `ctx.debug.action()`.

Put unit tests next to code (`*.test.ts`) and e2e specs in `e2e/<system>.spec.ts` (one file per system to avoid conflicts). Use a unique `?kingdom=` per test with `fresh=1`.

CI (`.github/workflows/ci.yml`) runs typecheck, lint, unit tests, build and e2e on every push and PR.

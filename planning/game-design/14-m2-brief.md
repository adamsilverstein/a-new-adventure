# 14 M2 brief: the village + forest slice

*The hand-off to the M2 build agents. Builds on D27 (M1 gate: go), [13-prototype-brief.md](13-prototype-brief.md), [07-production-plan.md](07-production-plan.md) and the M1 result in [WORKING-PLAN.md](WORKING-PLAN.md). Planning issue: [#48](https://github.com/adamsilverstein/a-new-adventure/issues/48).*

## The question

**Does the kingdom remembering make players want one more run?** M1 proved the toy (dash-smash feels good). It did not test the hook. M2 builds enough game to test it with 3-5 fresh strangers ([#34](https://github.com/adamsilverstein/a-new-adventure/issues/34)):

1. Do players **notice** what changed after a death, and go and look at it?
2. Do they start the next run **because** of what changed, or what an ancestor left?
3. Does found magic make later heirs feel stronger without making runs decision-free?

Designer priorities from the M1 review, in order of what the build spends on: **graphics, audio, level design, magic and progression.** Adam's words: "the basic mechanics feel good, obviously the graphics and audio need way more work, and the level design and magic/progression... all in all though this feels like a solid foundation!"

## Goal

The first playable slice from [03-macro-structure.md](03-macro-structure.md) (P5-04): the polished village and forest across three generations, one seal, and the grandfather's-chest moment. About 45 minutes of play: three generations of 10-15 minute runs. It contains the five-second clip, so it can seed a store page later.

## Scope: what's in

| Area | Contents | Parent |
|---|---|---|
| Graphics | Shared procedural art library (`src/art/`): palette, materials, lighting with the warm heir rim light, the parametric heir from the spike (young, adult, old) in the game, a village kit and a forest kit replacing greybox. No AI-generated meshes (art-spike recommendation 1) | [#32](https://github.com/adamsilverstein/a-new-adventure/issues/32) |
| Audio | A new `audio/` system that owns every sound: mixer with master, music and effects buses; the heirloom chime (music-box motif, key changes per generation); the core effects set; village, exploration and combat music layers mixed by game state. All synthesised with WebAudio in the repo, no downloaded assets | [#33](https://github.com/adamsilverstein/a-new-adventure/issues/33) |
| Level design | 15 forest rooms, each with base plus two generational states (45 forest room-states). A reworked village: clearer landmarks, a forest gate, a third state for the changed village rooms | [#25](https://github.com/adamsilverstein/a-new-adventure/issues/25) |
| Magic and progression | A new `magic/` system: item catalogue, stacking with diminishing returns, the first spell on a new Cast action about 10% into the forest, a forest shrine that offers one stackable item per generation, the founder's gauntlets moved onto the same rules | [#26](https://github.com/adamsilverstein/a-new-adventure/issues/26) |
| Enemies | Swarm (third type). Rusher and caster stay; tank waits for M3 | [#27](https://github.com/adamsilverstein/a-new-adventure/issues/27) |
| Guardian and seal | The forest seal guardian: fight it, or spare it when it yields; it remembers what earlier heirs did. Breaking the seal plays a short seal-break cinematic | [#28](https://github.com/adamsilverstein/a-new-adventure/issues/28) |
| Story | A new `story/` system: salience storylets keyed on world-state facts, village witnesses who comment on the family, chronicle lines on the generation card. About 80 lines | [#29](https://github.com/adamsilverstein/a-new-adventure/issues/29) |
| The clip | The grandfather's chest: camera push-in, a flicker of the ancestor hiding the blade, the blade glowing as the heir lifts it | [#30](https://github.com/adamsilverstein/a-new-adventure/issues/30) |
| Screens | Family tree (heirs, how each fell, what each changed and found) and map (known rooms and their current states), as tabs of the pause menu with their own key | [#31](https://github.com/adamsilverstein/a-new-adventure/issues/31) |
| Save | Already persists across sessions (see #18 below). Adds a "New kingdom" reset in the release build and keeps a reload from silently eating the pouch (QA P5) | [#18](https://github.com/adamsilverstein/a-new-adventure/issues/18) |
| Telemetry and difficulty | New counters for M2 (spells, finds, guardian outcome, changes noticed), and the difficulty targets below. Replaces #24, which had no stranger data to tune from | [#24](https://github.com/adamsilverstein/a-new-adventure/issues/24) |

M1 QA leftovers folded into tasks: P2 (relic floats over a later pit) and P4 (cracked wall reads weakly) go to the environment art pass; P5 (reload loses the pouch) to the save task; P8 (5 MB bundle) to integration; P10 (no damage events at 0% damage) is a telemetry note.

## Scope: what's out

River, castle and sealed chamber regions · tank enemy · keys and teleport networks · side caves · runtime AI · voice · the new-dynasty mode · Hades-style boons (O9 stays parked until the M2 telemetry says runs lack decisions) · AI-generated meshes · licensed or downloaded audio · a look editor · localisation beyond string tables.

## #18 status: persistence is mostly done

`KingdomStore` (`src/core/kingdom.ts`) already saves one kingdom per slot to localStorage (`ana:kingdom:<id>`) at room entry, death and bank, reloads it on boot, and refuses incompatible versions. Generation decides the next heir at death, so a reload never rerolls. What's missing: a reset a playtester can reach in the release build (`?fresh=1` is test-only), and reload mid-run drops the pouch with no relic (QA P5). Task W2-11 closes both; #18 can close with it.

## The forest

Fifteen rooms north of the village through a new gate in the back alley, so the gate is the reward for finishing the onboarding loop. Two branches meet at the thorn maze, so a run has a route choice, and a generational shortcut (blocked in base, cleared by the woodcutters in a later state) shortens the walk home to the bank from generation 2.

```mermaid
flowchart TB
    BA[back-alley<br/>village] -- north gate --> FE[forest-edge]
    FE --> BP[bramble-path] --> EH[ember-hollow<br/>first spell] --> MB[mossy-bridge<br/>dash gaps] --> WC[woodcutter-camp]
    WC -. shortcut, cleared from gen 2 .-> FE
    WC --> FO[fallen-oak<br/>rotten log, hidden chest] --> SH[swarm-hive<br/>swarm intro] --> MR[mushroom-ring<br/>shrine]
    WC --> HB[hunter-blind<br/>casters] --> SP[sunken-path<br/>gap maze] --> OS[old-shrine<br/>the family stash]
    MR --> TM[thorn-maze]
    OS --> TM
    TM --> SA[stag-approach<br/>calm before] --> GG[guardian-glade<br/>seal guardian] --> SS[seal-stone<br/>the seal]
```

| Set | Rooms | Built by |
|---|---|---|
| A | forest-edge, bramble-path, ember-hollow, mossy-bridge, woodcutter-camp, fallen-oak, swarm-hive, mushroom-ring | W1-04, states W2-03 |
| B | hunter-blind, sunken-path, old-shrine, thorn-maze, stag-approach, guardian-glade, seal-stone | W1-05, states W2-04 |

**Generational states.** Every forest room has `base` plus two authored states. The state vocabulary follows what the family did, so the change reads as theirs:

| Deed (generation/'s `ChangeReason`) | Typical state | Door tell |
|---|---|---|
| `died` | collapsed, a grave cairn, a fallen tree across the path | `collapsed-floor`, `barricaded` |
| `fought` (or heavy Ember use) | scorched clearing, burned brambles open a side path | `scorched` |
| `smashed` | cleared: woodcutters move in, a path opens | `cleared` (new) |
| `visited` / `time` | overgrown: brambles close a path, the stream floods | `overgrown`, `flooded` |

A state may follow another (`from`), so a room can move twice: base, then scorched, then regrown. Changes stay permanent and never reroll (M1 rule), at 2-3 per generation, with the death room always among them.

**Pacing (three generations, about 45 minutes).** Generation 1 learns the village onboarding and reaches ember-hollow (the first spell, about 10% in) and usually dies around woodcutter-camp. Generation 2 sees the first changes, finds the shrine, may reach the guardian. Generation 3 opens the grandfather's chest in old-shrine and has the best shot at the seal.

## Magic and progression

- **Found, never bought** (D11). Items work the moment they are granted and stay with the family in `kingdom.items`.
- **Stacking with diminishing returns.** Each item grants named bonuses (`HeirMods` below). Copies of the same bonus add up geometrically: the k-th copy adds `base x 0.6^(k-1)`, so the total approaches 2.5x one copy and later heirs never walk through everything. Pure rules in `magic/rules.ts`, unit-tested.
- **Catalogue for M2** (recommended, see Q1):

| Item | Where | Grants |
|---|---|---|
| `founders-gauntlets` | Inherited chest (M1) | Heavier finisher and dash strike (moved from player/'s hard-coded check onto `HeirMods`) |
| `ember-charm` | ember-hollow chest, about 10% into the forest | The Ember spell on the new Cast action: a short fire bolt (cooldown 1.2 s) that smashes pots, hurts enemies and burns brambles. Burns persist two ways, with no new save field: juice/'s existing scuff marks (`kind: 'scorch'`), and generation/ counting `spell:attack` in a room as `fought`, which favours its scorched state at the next handoff |
| `fleet-feather` | Shrine | Dash distance |
| `lodestone` | Shrine | Coin magnet radius |
| `heartwood-acorn` | Shrine | +half a heart of max health |
| `ancestor-blade` | The grandfather's chest | Attack damage; the sword glows |

- **The shrine** (mushroom-ring) refills once per generation. magic/ picks its item from the catalogue, favouring what the family has least of, seeded by `kingdom.seed` and the generation, so the same family always gets the same offer.

## The grandfather's chest (D33)

The first heir to walk into old-shrine leaves the family blade in a crest-locked chest there: the heir kneels for about a second and generation/ records a `Stash` (room, spot, the heir's look). The chest stays locked, with a crest tell that reads "not yet", until that heir's grandchild (generation + 2). With three generations in the slice, generation 3 opens generation 1's chest: the camera pushes in to the close-up framing the art spike recommended (O5), a translucent flicker of the grandfather (same face, older, built from the stored look) places the blade, then the present heir lifts it and it glows (`ancestor-blade`). The heirloom chime plays in this generation's key.

## Systems in M2

| System | Folder | Status | Owns |
|---|---|---|---|
| art | `src/art/` (new, shared library) | New | Palette, materials, lighting presets, the parametric heir builder and its clips, kit pieces. Importable from any system (like `world/rooms/`); imports only `three` and `@core` |
| audio | `src/systems/audio/` | New | The AudioContext, mixer, every sound cue and the music. juice/ stops making sound and emits `fx:sound` instead |
| magic | `src/systems/magic/` | New | Item catalogue, stacking rules, `HeirMods`, the shrine's offer, spell projectiles, sole writer of `kingdom.items` and `kingdom.finds` (W1-07 removes generation/'s one-line `items.push` for the inherited chest; generation/ keeps emitting `item:granted`) |
| story | `src/systems/story/` | New | Storylet engine and content, village witness NPCs (interactables, visuals from `src/art/`), barks and chronicle lines |
| guardian | `src/systems/guardian/` | New | The forest seal guardian, its memory of the family, the seal stone |
| world | `src/systems/world/` | Changed | Forest rooms, village rework, kit-based building, new prop kinds |
| generation | `src/systems/generation/` | Changed | Multi-state room progression, stashes, village third states, forest notes |
| player | `src/systems/player/` | Changed | The parametric heir in game, Cast action, applies `HeirMods` |
| enemies, combat | | Changed | Swarm; combat resolves `spell:attack` |
| camera | | Changed | Cinematic requests (push-in, hold, release) |
| settings | | Changed | Family tree and map tabs, New kingdom reset |
| hud, telemetry, loot, juice | | Changed | Barks, spell cooldown, guardian state; M2 counters; magnet radius from mods, P5; `fx:sound` |

Order in `src/systems/index.ts` (W1-01 registers the new ones as stubs): settings, telemetry, generation, **magic**, world, player, enemies, **guardian**, combat, loot, **story**, juice, **audio**, camera, hud. magic sits before world, player and combat so its `magic:changed` (emitted inside its `run:started` handler) reaches combat before combat refills hearts.

## Contracts

W1-01 adds all of this in one PR, so feature teams never edit shared files in wave 1. Everything is additive; `KINGDOM_SAVE_VERSION` stays 1 and `load()` fills new top-level fields from `newKingdom()`, so M1 saves on itch keep working. Systems must default missing nested fields (for example an M1 save's `heir.look`). An M1 save arrives with `items: ['founders-gauntlets']` and `finds: []`, so magic/ backfills one find (source `inherited-chest`, generation 1) for every owned item without one; otherwise stacks would read 0 and the heir would lose the heavy smash.

### Events (`src/core/events.ts`)

```ts
// Run and generation lifecycle (owner: generation/)
/** One per room that changed at a handoff, after generation:started. */
'room:changed': { roomId: RoomId; from: RoomStateId; to: RoomStateId; generation: number; reason: ChangeReason };
/** A crest-locked ancestor chest was opened by the heir it was meant for. camera/ and audio/ react. */
'stash:opened': { stashId: string; roomId: RoomId; itemId: string; position: Vec3; hiddenBy: { name: string; generation: number; look: HeirLook } };

// Player (owner: player/)
/** Cast pressed while the heir has a spell. A request: magic/ decides whether it fires (cooldown). */
'player:cast': { spellId: string; origin: Vec3; direction: Vec3 };

// Magic (owner: magic/)
/** The family's items or their combined bonuses changed. Emitted on run:started and after every item:granted. */
'magic:changed': { items: string[]; stacks: Record<string, number>; mods: HeirMods };
/** A cast actually fired. hud/ shows the cooldown. */
'spell:cast': { spellId: string; origin: Vec3; direction: Vec3; cooldownMs: number };
/** A spell projectile touched something. A request: combat/ resolves it like player:attack (team player). */
'spell:attack': { id: string; spellId: string; origin: Vec3; direction: Vec3; radius: number; damage: number; knockback: number; burns: boolean };

// Guardian and seal (owner: guardian/)
'guardian:encountered': { guardianId: string; roomId: RoomId; disposition: GuardianDisposition; generation: number };
/** Low on health, the guardian stops fighting. The heir may walk away (spare) or strike (slay). */
'guardian:yielded': { guardianId: string; roomId: RoomId; position: Vec3 };
'guardian:resolved': { guardianId: string; roomId: RoomId; outcome: GuardianOutcome; generation: number };
'seal:broken': { sealId: string; roomId: RoomId; generation: number; heirName: string; outcome: GuardianOutcome };

// Story (owner: story/)
'storylet:fired': { storyletId: string; channel: 'bark' | 'chronicle' | 'place'; roomId: RoomId | null };
/** A line to show. hud/ renders it: a bubble at `position`, or on the generation card for the chronicle. Always subtitled. */
'bark:show': { id: string; text: string; speaker: string | null; position: Vec3 | null; durationMs: number; channel: 'bark' | 'chronicle' };
'npc:talked': { npcId: string; roomId: RoomId };

// Camera (requests: anyone; started and ended owner: camera/)
/** Push the camera in to `focus`, hold, then return. player/ drops control between started and ended. */
'cinematic:request': { id: string; focus: Vec3; distance: number; pushMs: number; holdMs: number };
'cinematic:started': { id: string };
'cinematic:ended': { id: string };

// Feel requests (anyone; owner: audio/)
/** Play a sound cue from audio/'s catalogue (see audio/README.md). juice/ maps its recipes to cues. */
'fx:sound': { cue: string; position?: Vec3; strength?: number };

// Screens (owner: settings/)
'screen:opened': { screen: 'map' | 'family' };
'screen:closed': { screen: 'map' | 'family' };
```

Changed payloads (additive):

- `item:granted`'s owner comment becomes "whichever system grants it; magic/ records it". Its `source` adds `'shrine' | 'stash'`; new optional field `stack?: number` (copies the family now owns).
- `chest:opened.kind` adds `'shrine' | 'stash'`.

`ChangeReason` moves from `generation/rules.ts` to `src/core/types.ts` so the event can use it (generation/ re-exports it).

### Shared types (`src/core/types.ts`)

```ts
export type ChangeReason = 'died' | 'smashed' | 'fought' | 'visited' | 'time';
export type HeirAge = 'young' | 'adult' | 'old';
/** Parameters for src/art's heir builder. `params` keys are defined by src/art (hair, beard, build...). */
export interface HeirLook { seed: number; age: HeirAge; params: Record<string, number> }
export type GuardianDisposition = 'wary' | 'hostile' | 'friendly';
export type GuardianOutcome = 'spared' | 'slain' | 'passed';
/** Combined bonuses from the family's items. Multipliers are 1 and bonuses 0 with no items. */
export interface HeirMods {
	attackDamage: number;   // added to every swing
	smashRadius: number;    // multiplier on finisher and dash-strike radius
	smashDamage: number;    // added to finisher and dash strike
	dashDistance: number;   // multiplier
	magnetRadius: number;   // multiplier
	maxHearts: number;      // added to the base 3
	spell: { id: string; damage: number; radius: number; cooldownMs: number } | null;
	glow: string[];         // item ids with a visible effect on the heir (ancestor-blade glow)
}
```

### Save (`KingdomSave` in `src/core/kingdom.ts`)

```ts
heir: { name: string; generation: number; look?: HeirLook };   // look written by generation/ from the seed
/** Every magic item found, in order. Written by magic/. Feeds stacks, the family tree and storylets. */
finds: ItemFind[];
/** Ancestor chests. Written by generation/. */
stashes: Stash[];
/** Keyed by guardian id. Written by guardian/. */
guardians: Record<string, GuardianMemory>;
/** Keyed by seal id. Written by guardian/. */
seals: Record<string, SealRecord>;

interface ItemFind { itemId: string; generation: number; heirName: string; roomId: RoomId | null; source: 'inherited-chest' | 'chest' | 'shrine' | 'stash' | 'relic' }
interface Stash { id: string; roomId: RoomId; propId: string; itemId: string; position: Vec3; hiddenBy: { name: string; generation: number; look: HeirLook }; opensFrom: number; opened: boolean }
interface GuardianMemory { met: number[]; fought: number; spared: number; slain: number; lastOutcome: GuardianOutcome | null; disposition: GuardianDisposition }
interface SealRecord { broken: boolean; generation: number | null; heirName: string | null; outcome: GuardianOutcome | null }
```

`GenerationRecord` adds optional `look?: HeirLook`, `changes?: { roomId: RoomId; from: RoomStateId; to: RoomStateId; reason: ChangeReason }[]` and `finds?: string[]`, so the family tree can say what each heir changed and found. Private state (storylets fired, shrine offers, music position) goes in `ctx.kingdom.slice()`, not here.

### Room data (`src/systems/world/rooms/types.ts`)

- `RoomDef.area` adds `'forest'`. New optional `RoomDef.map?: { x: number; y: number }` (grid cell for the map screen; every M2 room gets one).
- `PropKind` adds `'bramble'` (breakable, 1 hp, burnable), `'rotten-log'` (like a cracked wall, 3 hp), `'shrine'`, `'stash-chest'`, `'seal-stone'`.
- `BlockDef.kind` adds `'tree'` (blocks like a pillar, cut away like a wall).
- `SpawnDef.kind` adds `'swarm'` and `'guardian'`; new optional `count?: number` (swarm size).
- `RoomStateDef` adds optional `from?: RoomStateId[]` (states it may follow, default `['base']`), `deeds?: ChangeReason[]` (deeds that favour it) and `npcs?: NpcDef[]`.
- `DoorTell.kind` adds `'cleared'`.
- `NpcDef = { id: string; role: string; x: number; z: number; facing?: number }`. story/ builds and owns NPCs; world/ only carries the data.

### Settings and input

- `Settings` adds `musicVolume` and `sfxVolume` (0-1, defaults 0.7 and 0.9); `volume` stays the master.
- `ACTIONS` adds `cast` (Q, V and middle mouse; pad LB = 4) and `map` (M and Tab; pad Back/Select = 8, which moves off `pause`, leaving Start on pause). Input must `preventDefault` Tab (browser focus) and middle mouse (autoscroll on Windows), and the README controls table changes with pad 8.

### Shared art library

`src/art/` joins `world/rooms/` as importable from any system. The ESLint rule's `PUBLIC_PATHS` gains it, and a second rule stops `src/art/` from importing any system. Its README is the contract: `buildHeir(look): HeirModel` (a `Group` plus clip names `idle`, `walk`, `dash`, `attack`, `kneel`), `lookFor(seed, generation, age)`, `PALETTE`, `materials`, `kit.<piece>(params)`.

### Stubs

W1-01 also creates: empty `GameSystem`s with READMEs for `audio/`, `magic/`, `story/`, `guardian/`, registered in the order above; `src/art/README.md`; and the 15 forest room files (`world/rooms/forest/<id>.ts`) with id, size, `map` cell and door links per the graph, an empty `base`, registered in `ROOMS`. Room teams then edit only their own room files.

## Difficulty targets (replaces #24)

There is no stranger telemetry yet, so these are design targets to tune against during integration and then check in #34:

| Measure | Target |
|---|---|
| Run length | 10-15 min median; first run at least 4 min |
| Deaths before the guardian is first reached | 2-4 runs |
| Runs that bank at least once | 40-70% |
| Coins lost to relics vs banked | Between 1:3 and 1:1 |
| Hits taken per forest room | 0.5-1.5 for a first visit |
| Changed rooms entered by the next heir within their run | At least 1 of the 2-3 changed |
| Guardian outcomes across testers | Both spare and slay happen at least once |

## Wave order

Each issue is about a day of agent work. Every issue's PR includes screenshots or a short screencast for visual changes, a unit or Playwright test, and goes through the review stage.

```mermaid
flowchart LR
    subgraph W1["Wave 1: foundations (9, parallel)"]
        C[01 Contracts] --> F1[04 Forest rooms A] & F2[05 Forest rooms B] & V[06 Village rework]
        A[02 Art library] 
        AU[03 Audio engine]
        M[07 Magic rules]
        SW[08 Swarm]
        ST[09 Storylet engine]
    end
    subgraph W2["Wave 2: content and feel (11)"]
        H[01 Heir in game] 
        K[02 Environment kit]
        S1[03 Forest states A] 
        S2[04 Forest states B]
        G[05 Multi-state generation]
        E[06 Ember and Cast]
        GU[07 Seal guardian]
        CH[08 Chime and sound set]
        MU[09 Music layers]
        NPC[10 Village witnesses]
        SV[11 New kingdom, P5]
    end
    subgraph W3["Wave 3: moments and screens (6)"]
        CL[01 Grandfather's chest]
        SB[02 Seal-break cinematic]
        FT[03 Family tree and map]
        HU[04 HUD for M2]
        TE[05 Telemetry for M2]
        IN[06 Integration]
    end
    W1 --> W2 --> W3 --> QA[W4 Fresh-eyes QA] --> P[#34 stranger playtest]
```

**Wave 1.** W1-01 (contracts) is small and goes first; review and merge it within a few hours. W1-02, 03, 07, 08 and 09 start at the same time, because each works in its own new or owned folder and codes against the contract text above (rebase once W1-01 merges). W1-04, 05 and 06 start when W1-01 merges, since they fill its room stubs.

| Task | Writes | Shared-file risk |
|---|---|---|
| W1-01 Contracts | `src/core/{events,types,kingdom,settings}.ts`, `core/input/bindings.ts`, `systems/index.ts`, `eslint.config.js`, `world/rooms/{types,index}.ts`, stubs | The only W1 task in shared files |
| W1-02 Art library | `src/art/**`, `core/renderer.ts` (lights only), `art-spike/` | renderer.ts: no one else in W1 |
| W1-03 Audio engine | `systems/audio/**`, `systems/juice/{sfx,index}.ts` | juice/: no one else in W1 |
| W1-04 Forest rooms A | 8 files in `world/rooms/forest/` | none |
| W1-05 Forest rooms B | 7 files in `world/rooms/forest/` | none |
| W1-06 Village rework | `world/rooms/{village,market-street,back-alley,...}.ts`, `world/build.ts` (cracked wall read, P4) | build.ts: no one else in W1 |
| W1-07 Magic rules | `systems/magic/**` | none |
| W1-08 Swarm | `systems/enemies/**` | none |
| W1-09 Storylet engine | `systems/story/**` | none |

**Wave 2** (after the W1 pieces each task names). Known overlaps: W2-01 and W2-06 both touch `player/` (visual.ts vs index.ts and motor.ts; merge W2-01 first); W2-02 and W2-03/04 both touch forest rooms (W2-02 only maps block and prop kinds to kit pieces in `world/build.ts`, room files stay with the level teams); W2-08 and W2-09 share `audio/` (cues vs music files).

**Wave 3** needs most of wave 2. W3-06 integration merges everything, runs the three-generation smoke test, tunes against the difficulty targets and cuts the bundle (QA P8). W4 is a fresh-eyes QA pass by a teammate who built none of it, then #34.

## Task issues

Milestone M2 Slice, label `m2`, on the board in Todo. Suggested owners are role names; the lead maps them to the live roster. Ids like W1-04 in this brief map to these issues.

| Id | Issue | Task | Suggested owner | Depends on |
|---|---|---|---|---|
| W1-01 | [#50](https://github.com/adamsilverstein/a-new-adventure/issues/50) | M2 contracts: events, save fields, room types, src/art and system stubs | `scaffold` | - |
| W1-02 | [#51](https://github.com/adamsilverstein/a-new-adventure/issues/51) | Art library: palette, materials, lighting and the parametric heir in src/art | `art` | [#50](https://github.com/adamsilverstein/a-new-adventure/issues/50) (soft: start alongside) |
| W1-03 | [#52](https://github.com/adamsilverstein/a-new-adventure/issues/52) | Audio engine: audio/ system, mixer buses and fx:sound, juice sound moved over | `audio` | [#50](https://github.com/adamsilverstein/a-new-adventure/issues/50) (soft: start alongside) |
| W1-04 | [#53](https://github.com/adamsilverstein/a-new-adventure/issues/53) | Forest rooms A: base layouts for the first eight forest rooms | `world` | [#50](https://github.com/adamsilverstein/a-new-adventure/issues/50) |
| W1-05 | [#54](https://github.com/adamsilverstein/a-new-adventure/issues/54) | Forest rooms B: base layouts for the last seven forest rooms | `level` | [#50](https://github.com/adamsilverstein/a-new-adventure/issues/50) |
| W1-06 | [#55](https://github.com/adamsilverstein/a-new-adventure/issues/55) | Village rework: landmarks, forest gate, sightlines and the cracked wall read | `village` | [#50](https://github.com/adamsilverstein/a-new-adventure/issues/50) |
| W1-07 | [#56](https://github.com/adamsilverstein/a-new-adventure/issues/56) | Magic rules: item catalogue, stacking with diminishing returns, HeirMods | `magic` | [#50](https://github.com/adamsilverstein/a-new-adventure/issues/50) (soft: start alongside) |
| W1-08 | [#57](https://github.com/adamsilverstein/a-new-adventure/issues/57) | Swarm enemy: small, many, dash-smash friendly | `combat` | [#50](https://github.com/adamsilverstein/a-new-adventure/issues/50) (soft: start alongside) |
| W1-09 | [#58](https://github.com/adamsilverstein/a-new-adventure/issues/58) | Storylet engine: salience matching on world-state facts | `story` | [#50](https://github.com/adamsilverstein/a-new-adventure/issues/50) (soft: start alongside) |
| W2-01 | [#59](https://github.com/adamsilverstein/a-new-adventure/issues/59) | Heir in game: the parametric heir replaces the capsule, aged by generation | `player` | [#50](https://github.com/adamsilverstein/a-new-adventure/issues/50), [#51](https://github.com/adamsilverstein/a-new-adventure/issues/51) |
| W2-02 | [#60](https://github.com/adamsilverstein/a-new-adventure/issues/60) | Environment kit: village and forest pieces replace greybox | `world-art` | [#50](https://github.com/adamsilverstein/a-new-adventure/issues/50), [#51](https://github.com/adamsilverstein/a-new-adventure/issues/51), [#53](https://github.com/adamsilverstein/a-new-adventure/issues/53), [#54](https://github.com/adamsilverstein/a-new-adventure/issues/54), [#55](https://github.com/adamsilverstein/a-new-adventure/issues/55) |
| W2-03 | [#61](https://github.com/adamsilverstein/a-new-adventure/issues/61) | Forest states A: two generational states for each room in set A | `world` | [#53](https://github.com/adamsilverstein/a-new-adventure/issues/53), [#50](https://github.com/adamsilverstein/a-new-adventure/issues/50) |
| W2-04 | [#62](https://github.com/adamsilverstein/a-new-adventure/issues/62) | Forest states B: two generational states for each room in set B | `level` | [#54](https://github.com/adamsilverstein/a-new-adventure/issues/54), [#50](https://github.com/adamsilverstein/a-new-adventure/issues/50) |
| W2-05 | [#63](https://github.com/adamsilverstein/a-new-adventure/issues/63) | Multi-state generation: from-chains, deed-matched states, village third states | `generation` | [#50](https://github.com/adamsilverstein/a-new-adventure/issues/50) |
| W2-06 | [#64](https://github.com/adamsilverstein/a-new-adventure/issues/64) | Ember and Cast: the first spell in play | `magic` | [#56](https://github.com/adamsilverstein/a-new-adventure/issues/56), [#53](https://github.com/adamsilverstein/a-new-adventure/issues/53), [#50](https://github.com/adamsilverstein/a-new-adventure/issues/50) |
| W2-07 | [#65](https://github.com/adamsilverstein/a-new-adventure/issues/65) | Seal guardian: the Old Stag, its memory and the seal stone | `guardian` | [#50](https://github.com/adamsilverstein/a-new-adventure/issues/50), [#54](https://github.com/adamsilverstein/a-new-adventure/issues/54) |
| W2-08 | [#66](https://github.com/adamsilverstein/a-new-adventure/issues/66) | Heirloom chime and the core sound set | `audio` | [#52](https://github.com/adamsilverstein/a-new-adventure/issues/52) |
| W2-09 | [#67](https://github.com/adamsilverstein/a-new-adventure/issues/67) | Music: village theme with exploration and combat layers | `audio-music` | [#52](https://github.com/adamsilverstein/a-new-adventure/issues/52) |
| W2-10 | [#68](https://github.com/adamsilverstein/a-new-adventure/issues/68) | Village witnesses and the first story lines | `story` | [#58](https://github.com/adamsilverstein/a-new-adventure/issues/58), [#55](https://github.com/adamsilverstein/a-new-adventure/issues/55), [#51](https://github.com/adamsilverstein/a-new-adventure/issues/51) |
| W2-11 | [#69](https://github.com/adamsilverstein/a-new-adventure/issues/69) | Save: New kingdom in the release build, and reload keeps the pouch | `settings` | [#50](https://github.com/adamsilverstein/a-new-adventure/issues/50) |
| W3-01 | [#70](https://github.com/adamsilverstein/a-new-adventure/issues/70) | The grandfather's chest: stash, camera push-in, ancestor flicker | `generation` | [#59](https://github.com/adamsilverstein/a-new-adventure/issues/59), [#63](https://github.com/adamsilverstein/a-new-adventure/issues/63), [#64](https://github.com/adamsilverstein/a-new-adventure/issues/64), [#54](https://github.com/adamsilverstein/a-new-adventure/issues/54) |
| W3-02 | [#71](https://github.com/adamsilverstein/a-new-adventure/issues/71) | Seal-break cinematic: the kingdom shifting across generations | `guardian` | [#65](https://github.com/adamsilverstein/a-new-adventure/issues/65), [#70](https://github.com/adamsilverstein/a-new-adventure/issues/70) |
| W3-03 | [#72](https://github.com/adamsilverstein/a-new-adventure/issues/72) | Family tree and map screens in the pause menu | `settings` | [#50](https://github.com/adamsilverstein/a-new-adventure/issues/50), [#59](https://github.com/adamsilverstein/a-new-adventure/issues/59), [#63](https://github.com/adamsilverstein/a-new-adventure/issues/63) |
| W3-04 | [#73](https://github.com/adamsilverstein/a-new-adventure/issues/73) | HUD for M2: barks, spell cooldown, item stacks, guardian cues | `hud` | [#58](https://github.com/adamsilverstein/a-new-adventure/issues/58), [#64](https://github.com/adamsilverstein/a-new-adventure/issues/64), [#65](https://github.com/adamsilverstein/a-new-adventure/issues/65) |
| W3-05 | [#74](https://github.com/adamsilverstein/a-new-adventure/issues/74) | Telemetry for M2 and the difficulty targets | `telemetry` | [#63](https://github.com/adamsilverstein/a-new-adventure/issues/63), [#64](https://github.com/adamsilverstein/a-new-adventure/issues/64), [#65](https://github.com/adamsilverstein/a-new-adventure/issues/65) |
| W3-06 | [#75](https://github.com/adamsilverstein/a-new-adventure/issues/75) | M2 integration: merge, three-generation smoke test, tuning and bundle | `integration` | [#70](https://github.com/adamsilverstein/a-new-adventure/issues/70), [#71](https://github.com/adamsilverstein/a-new-adventure/issues/71), [#72](https://github.com/adamsilverstein/a-new-adventure/issues/72), [#73](https://github.com/adamsilverstein/a-new-adventure/issues/73), [#74](https://github.com/adamsilverstein/a-new-adventure/issues/74), [#60](https://github.com/adamsilverstein/a-new-adventure/issues/60), [#61](https://github.com/adamsilverstein/a-new-adventure/issues/61), [#62](https://github.com/adamsilverstein/a-new-adventure/issues/62), [#66](https://github.com/adamsilverstein/a-new-adventure/issues/66), [#67](https://github.com/adamsilverstein/a-new-adventure/issues/67), [#68](https://github.com/adamsilverstein/a-new-adventure/issues/68), [#69](https://github.com/adamsilverstein/a-new-adventure/issues/69), [#57](https://github.com/adamsilverstein/a-new-adventure/issues/57) |
| W4-01 | [#76](https://github.com/adamsilverstein/a-new-adventure/issues/76) | Fresh-eyes QA of the M2 slice | `qa` | [#75](https://github.com/adamsilverstein/a-new-adventure/issues/75) |

## Risks

| Risk | Mitigation |
|---|---|
| Art pass eats the slice: 15 new rooms plus a kit in one wave | Procedural kit only (no AI meshes), one contact-sheet capture per kit like the spike's, Adam curates screenshots in PRs, not in a 3D tool |
| 45 forest room-states is more authoring than M1's 3 | Split across two level teams; `deriveState()` patches keep states small; `validateRooms()` checks every state |
| World-state sprawl (top risk 4): stashes, guardians, finds, room chains | Everything typed in `KingdomSave` up front; private state in slices; one save-compat unit test loads an M1 save |
| Magic makes runs decision-free or later heirs too strong | Diminishing returns in pure, tested rules; telemetry counts spells and finds; tune at integration |
| Synthesised music sounds cheap | Small, melodic, music-box palette that suits the storybook tone; Adam reviews a screencast with sound; an AI-music swap stays possible later through the same mixer |
| Wave-1 contract churn | Contracts merge first; later changes are additive one-liners called out in the PR |
| The hook still goes untested | #34 is the M2 gate; the playtest kit gains questions for half B and telemetry for "changes noticed" |

## Definition of done

- Playable from the itch.io link: village plus 15 forest rooms, three generations, one seal.
- Playwright smoke test of three generations: the first spell in generation 1, a changed forest room in generation 2, the grandfather's chest in generation 3, and the guardian both spared and slain (two kingdoms).
- First load no bigger than M1's 1.86 MB gzip despite the new art and audio (QA P8), with music and anything off the first screen loaded after the title card.
- 60 fps on the M1 test machine in the busiest forest room; input latency still under 50 ms.
- Telemetry exports the M2 counters; the playtest kit is updated for #34.
- Every issue in the task table closed with screenshots or screencasts reviewed.

## Questions for Adam (answered)

**Answered 2026-10-29: Adam chose the recommended option (a) for all five, and kept the grandfather's-chest rule.** Recorded as accepted decisions D28-D33 in [10-decision-log.md](10-decision-log.md): D28 Ember charm, D29 warm storybook, D30 synthesised music, D31 two-branch forest with the generational shortcut, D32 the Old Stag, D33 the chest opens for generation + 2.

Each had a recommended option first:

1. **What is the first magic item?**
   - **(a) Recommended: the Ember charm.** A spell on a new Cast button: a short fire bolt that smashes pots, hurts enemies and burns brambles, and leaves scorch marks the kingdom keeps. Later copies from the shrine add damage and radius with diminishing returns.
   - (b) A passive item (for example faster dash), no new button; spells wait for M3.
   - (c) A dash upgrade: dashing leaves a short fire trail, so the spell rides the existing toy.
2. **Which look should the art pass aim for?** (O6)
   - **(a) Recommended: warm storybook.** Flat-shaded medium-poly with soft gradients, a warm low sun, saturated greens and terracotta, a warm rim on the heir (Wind Waker meets Hades' warmth).
   - (b) Painterly: hand-painted-looking textures generated in code, softer and busier.
   - (c) Toon: bold outlines and two-tone shading, the most readable, the least "medium-poly".
3. **How should M2's music be made?**
   - **(a) Recommended: synthesised in the repo.** WebAudio music-box and soft pad voices, a village theme with exploration and combat layers mixed by game state, the heirloom chime in each generation's key. No downloads, fully agent-built.
   - (b) Sound effects and the chime only in M2; music waits for M3.
   - (c) Adam generates tracks with an AI music tool and commits them; agents build the mixer and the stem switching.
4. **How should the forest be laid out?**
   - **(a) Recommended: two branches that rejoin before the guardian,** plus a generational shortcut home from generation 2 (the graph above). Route choice each run, a short walk back to the bank.
   - (b) One linear path of 15 rooms: easier to tune, no route choice.
   - (c) An open hub: a central clearing with spokes, the guardian behind three spokes' worth of finds.
5. **Who is the forest seal guardian, and how does sparing work?**
   - **(a) Recommended: the Old Stag,** a centuries-old forest spirit. At low health it kneels (yields); the heir spares it by walking away, or slays it with one more strike. If an earlier heir spared it, later heirs find it friendly and it lets them pass to the seal; if one slew it, its fawn guards the glade, warier and harder.
   - (b) A forest troll, to match the troll at the river bridge (the bridge then needs a different guardian).
   - (c) A guardian you can only fight in M2; sparing arrives with the bridge troll in M3.

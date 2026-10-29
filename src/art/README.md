# src/art/ - owner #51

The shared procedural art library: palette, materials, lighting presets, the parametric heir builder and its clips, and the village and forest kit pieces. No AI-generated meshes and no downloaded assets; everything is built in code with Three.js.

Stub from [#50](https://github.com/adamsilverstein/a-new-adventure/issues/50): this README is the contract until [#51](https://github.com/adamsilverstein/a-new-adventure/issues/51) lands the code. The heir builder ports `art-spike/src/` (rig, clips, age variants).

## Import rules

- **Any system may import it**, as `@art/...` (like `@core/...`). It is a library, not a system: no `GameSystem`, no events, no `ctx`.
- **It imports only `three` and `@core/...`.** ESLint (`ana/art-imports`) fails the build if a file here imports a system or anything else.

```mermaid
flowchart LR
    core["@core"] --> art["@art"]
    three --> art
    art --> player & world & story & generation & guardian
```

## Contract

| Export | Shape | Used by |
|---|---|---|
| `buildHeir(look: HeirLook): HeirModel` | `HeirModel` = `{ group: Group; clips: Record<HeirClip, AnimationClip>; dispose(): void }`, `HeirClip` = `'idle' \| 'walk' \| 'dash' \| 'attack' \| 'kneel'` | player/ (the heir), generation/ (ancestor flicker), settings/ (family tree) |
| `lookFor(seed: number, generation: number, age: HeirAge): HeirLook` | Deterministic: the same family seed and generation always give the same face | generation/ (writes `kingdom.heir.look`) |
| `PALETTE` | Named colours for the warm storybook look, plus colour-safe alternates | everyone |
| `materials` | Shared, cached materials. Never mutate one; clone it | world/, enemies/, loot/, story/ |
| `lighting` | Presets per area (`village`, `forest`) with the warm rim on the heir | `core/renderer.ts` |
| `kit.<piece>(params)` | Village and forest pieces (trees, brambles, walls, shrine, seal stone...) returning a `Group` | world/ (`build.ts`) |

`HeirLook` and `HeirAge` live in `@core/types` so saves and events can carry them without importing three. `HeirLook.params` keys (hair, beard, build...) are defined here; readers must default any key a save lacks.

The look aimed for is the brief's recommendation (warm storybook, Q2 in 14-m2-brief.md): flat-shaded medium-poly, soft gradients, a warm low sun. Keep look choices in `PALETTE`, `materials` and `lighting` so a different answer to Q2 is a data change.

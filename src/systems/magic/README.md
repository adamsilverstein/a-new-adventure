# magic/ - owner #56 / #64

Item catalogue, stacking with diminishing returns, `HeirMods`, the ember chest and the shrine, and spell bolts. Sole writer of `kingdom.items` and `kingdom.finds`.

| | |
|---|---|
| Emits | `magic:changed` (on `run:started` and after every `item:granted`), `spell:cast` (a cast fired), `spell:attack` (a bolt burst; a skipping bolt sends one per burst, same `id`), `heal:request` (`sourceId: 'willow-band'`, a cleared room or a guardian's yield; `rest:<room>`, a rest), `fire:light` (the bridge foot's fire, as an heir rests there and each time they come back), `item:granted` with `source: 'chest'` (`CHEST_ITEMS`), `'shrine'` or `'gift'` (`ROOM_GIFTS`), with `stack`; `chest:opened` with `kind: 'shrine'` (world/ owns the other kinds; it only builds the shrine's plinth, so magic/ owns its interaction) |
| Consumes | `run:started`, `item:granted`, `player:cast`, `chest:opened` (`normal` and `hidden` for `CHEST_ITEMS`, `shrine`), `room:entered`, `room:exited` (drops bolts in flight), `enemy:died` and `guardian:yielded` (the willow band's clear check), `surprise:warned`, `surprise:called-off` and `surprise:ended` (nobody rests in an ambush), `kingdom:reset` |
| Writes | `ctx.entities.interactables` (shrine props), `kingdom.items`, `kingdom.finds`, slice `systems.magic` (`offers`: the forest shrine's item per generation; `taken`: generations that took it; `river`: the same for the river shrine) |
| Reads | `world/rooms` (shrine props), `kingdom.seed`, `.generation`, `.heir`, `.history`, `ctx.entities.damageables` (bolt contact, skip targets, whether a room is clear), static colliders (bolt walls) |
| Debug | `__game.magic`: `{ items, stacks, mods, offer, shrineTaken, riverOffer, riverShrineTaken, cooldownLeftMs, bolts }` (each bolt with `skips` left and the ids it has `struck`); `__game.do('devBramble', x, z)` drops a test bramble in the current room until world/ builds forest brambles (#53) |

## Items

Pure rules and the catalogue live in `rules.ts`. Ids are data, not types, so a rename or retune is a one-line change there. Names register as `item.<id>` strings.

| Item | Where | One copy grants | Stacks to (limit) |
|---|---|---|---|
| `founders-gauntlets` | Inherited chest | Finisher and dash strike: radius x1.5, +1 damage (player/'s M1 numbers) | x2.25, +2.5 |
| `ember-charm` | ember-hollow chest, shrine | The Ember spell: 2 damage, 0.6 m radius, 1.2 s cooldown | 5 damage, 1.5 m; cooldown stays 1.2 s |
| `fleet-feather` | Shrine | Dash distance x1.25 | x1.625 |
| `lodestone` | Shrine | Coin magnet radius x1.5 | x2.25 |
| `heartwood-acorn` | Shrine | +0.5 max hearts | +1 (quarter hearts, see below) |
| `ancestor-blade` | Grandfather's chest | +1 attack damage on every swing; the sword glows (`mods.glow`) | +2.5 |
| `kingfisher-feather` | fishers-hut `kingfisher-chest` (once per family) | `dashCharges` +1: a second dash before the cooldown | always 2 dashes; recharge x0.7 (see below) |
| `skipping-stone` | River shrine | `spell.bounces` 1: the bolt skips on to a second target | 2 skips from four copies; nothing without a spell |
| `reed-whistle` | River shrine | `deflectWindowMs` +60 (180 to 240 ms) | +150 ms |
| `willow-band` | River shrine | `healOnClear` a quarter heart when a room's enemies are all down or yielded | half a heart (quarter hearts) |
| `ferrymans-coin` | The ferryman's gift: magic/ grants it (`source: 'gift'`) the first time an heir enters ferry-landing in `cleared` (`roomGift`) | `relicBonus` x1.25 on recovered relic coins | x1.625 |
| `lantern-moth` | otter-holt `moth-chest`, a hidden chest (once per family) | `revealRadius` 6 m: hidden chests and prizes glint through walls | 15 m |
| `bridge-iron` | The troll's gift (guardian/, `source: 'gift'`) | `smashDamage` +1 (heavier knockback is player/'s, keyed off smash damage, #280) | +2.5 |

M3a's mods are rules only here; player/, combat/ and loot/ apply them (#280, #279). Item names, find lines (`item.<id>.desc`) and family-tree lines (`item.<id>.tree`) for the river items are placeholders until the style guide (#265); the items batch redrafts them.

## Stacking curve

Copies are counted from `kingdom.finds` (`stacksFrom`); `kingdom.items` holds each id once. The k-th copy of a bonus adds `base x 0.6^(k-1)`, so n copies give `base x (1 - 0.6^n) / 0.4`, which approaches but never passes 2.5x one copy. Multipliers stack the part above 1.

| Copies | 1 | 2 | 3 | 4 | 5 | 10 | limit |
|---|---|---|---|---|---|---|---|
| Total, in copies' worth | 1.00 | 1.60 | 1.96 | 2.18 | 2.30 | 2.48 | 2.50 |
| What that copy added | 1.00 | 0.60 | 0.36 | 0.22 | 0.13 | 0.01 | |

```mermaid
xychart-beta
    title "Stacked total (x one copy)"
    x-axis "copies" [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    y-axis "x one copy" 0 --> 2.5
    line [1.00, 1.60, 1.96, 2.18, 2.30, 2.38, 2.43, 2.46, 2.47, 2.48]
```

`maxHearts` snaps down to quarter hearts in `modsFor` (magic/ owns the rounding), so hud/ can draw it exactly: one acorn +0.5, two or three +0.75, four or more +1. Flooring keeps it under the cap. `healOnClear` snaps the same way: one to three willow bands a quarter heart, four or more a half.

`spell.bounces` floors to whole skips (one to three stones 1, four or more 2) and is set only when a spell is active; with no skipping stone it is absent.

`dashCharges` stacks like any bonus (1, 1.6, 1.96, ...). `dashChargeCount(mods)` turns it into dashes: the base 1 plus one for any feather, never a third. The part past the first copy shortens the recharge: `dashRechargeScale(mods)` is `1 - 0.2 x (dashCharges - 1)`, so 0.88 for two feathers, down to 0.7 at the limit. Both live in `@core/types` (magic/ re-exports them), since player/ can't import magic/; player/ uses both (#280).

## Rules

- `modsFor(stacks)` returns `noMods()` with no items and ignores ids the catalogue doesn't know, so an old save survives a catalogue change. Only one spell is active: the first in catalogue order.
- **The inherited chest** hands down the same heirloom every generation, so a grant with `source: 'inherited-chest'` adds a find only if the family has none of that item yet (`addsCopy`). The gauntlets stay a stack of 1. Chests, the shrine and stashes always add a copy.
- **M1 backfill.** M1 saves have `items: ['founders-gauntlets']` and `finds: []`. On `run:started`, every owned item without a find gets one (`source: 'inherited-chest'`, generation 1, the founder's name from history), so the gauntlets stack 1 instead of 0.
- **Shrine offer** (`shrineOffer`): one of the shrine items (ember-charm, fleet-feather, lodestone, heartwood-acorn) the family has fewest copies of, picked by a stream seeded from `kingdom.seed` and the generation. magic/ fixes it in the slice the first time a generation starts, so a grant later that generation doesn't change it.
- **The river shrine** (any `shrine` prop in a `river` room, heron-island): draws on the river pool (skipping-stone, reed-whistle, willow-band) and the forest pool together, takes what the family has fewest of, and lets a river item win any tie, so it offers river items first and forest items once the family holds more river items than forest ones. Its own seeded stream (`shrine:river:<generation>`). The skipping stone is left out of either pool until the family has the ember charm (`needs`). Each shrine gives one item per generation; the river's offers and takings live under `systems.magic.river`, so M2 slices load unchanged.

## Ember (#64)

- **Cast** (Q, V, middle click, LB): player/ emits `player:cast` when `mods.spell` is set. magic/ fires only if the cooldown (1.2 s) has passed, emits `spell:cast` (hud/ draws the cooldown), and launches a bolt 0.5 m in front of the heir.
- **The bolt** (`spell.ts`, pure): 14 m/s at chest height for up to 9 m. It stops at the first static collider (a Rapier ray, so it flies over gaps and stops at walls, but hops a wall no higher than 1 m, such as the troll bridge's: `colliderFilter` in world/, #748), bursts on the first damageable that isn't the heir's, and fizzles at range. A burst emits `spell:attack` (radius and damage from `mods.spell`, `burns: true`); combat/ resolves it like a swing, so pots and brambles break and enemies take damage. The bolt and burst are unlit additive meshes with no point light: an always-present light costs every lit fragment on software GL (a suspect in CI's slow hud budget runs), and adding one per cast would recompile shaders. juice/'s impact flash lights the burst.
- **Skips** (the skipping stone, `spell.bounces`): a bolt that bursts on anything it can hit (a foe, a pot, a bramble), not on a wall, goes on to the nearest live foe within 6 m (`BOLT.skipRange`) that none of its bursts has caught, with a fresh 9 m range (`skipBolt`). Each burst is its own `spell:attack` under the bolt's id, so combat/ credits both to the bolt and guardian/ still never takes one for the heir's own strike. A later burst carries the ids the earlier ones caught as `spare`, and combat/ leaves those alone, so a foe standing next to the second target takes one burst, not two.
- **Burns persist** with no new save field: juice/ leaves a scorch scuff at every burning burst, and generation/ counts `spell:attack` in a room as `fought` (#63).
- **Where it comes from**: the `ember-chest` in ember-hollow grants `ember-charm` while the family has none (`chestItem`); later copies come from the shrine. The shrine: magic/ registers an interactable (prompt `prompt.shrine`, "Receive") on every `shrine` prop in the room it enters, disabled once this generation has taken it. Using it emits `chest:opened` with `kind: 'shrine'`, and magic/ grants this generation's offer once per generation, with `stack` set to the copies the family will own. The mushroom ring's shrine is also the rest before the stag (`RESTS`, #806): a whole heart, once per heir (`rested`). A hurt heir gets it with the item; a whole one keeps it, and the shrine then says "Rest" once they are hurt. By the river it is the cold fire ring at the bridge foot, the last quiet room before Old Tollan: one press lights it and gives the heart, and it burns for the rest of that heir's life. Nobody rests with an enemy up in the room, nor from the first sign of an ambush to its end.

## Heal on clear (the willow band)

When an `enemy:died` leaves no live enemy-team damageable in the heir's room, magic/ sends `heal:request` for `mods.healOnClear` hearts; combat/ heals up to the max and sends `player:healed`. Once per room visit.

A guardian's fight is won when it kneels, so `guardian:yielded` runs the same check and the band heals then, before the spare-or-slay choice (#322). Sparing and slaying are worth the same quarter heart, for the troll and the Old Stag alike:

- The kneeling guardian stays alive, but from its yield it no longer counts as a foe for the rest of the visit (its damageable is `<roomId>:<guardianId>`).
- Slaying it afterwards doesn't heal again: the visit has already paid.
- If another enemy is still up at the yield, the heal waits for that enemy's `enemy:died`.

## Notes

- Sits before world, player and combat in `systems/index.ts`, so the `magic:changed` it emits inside its `run:started` handler reaches combat before combat refills hearts.
- `item:granted.stack` is set only on grants magic/ makes itself (the ember chest, the shrine). generation/'s inherited-chest grant has none. For a count you can rely on, read `magic:changed.stacks`, which follows every grant synchronously.
- Every grant saves the kingdom: generation/ saves before it emits `item:granted`, so magic/ saves again after recording.
- Systems that apply mods start from `noMods()` (`@core/types`) and replace it on every `magic:changed`: player/ (attack, smash, dash, the spell), loot/ (`magnetRadius`), combat/ (`maxHearts` on top of the base 3).

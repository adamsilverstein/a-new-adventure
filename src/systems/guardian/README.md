# guardian/ - owner #65 / #71

The forest seal guardian (the Old Stag, D32), its memory of the family, and the seal stone.

| | |
|---|---|
| Emits | `guardian:encountered`, `guardian:yielded`, `guardian:resolved`, `seal:broken`; like enemies/: `enemy:spawned`, `enemy:telegraph`, `enemy:attack`; feel: `fx:shake`, `fx:impact`, `fx:rumble`, `fx:sound` |
| Consumes | `room:entered` (spawn the guardian and the seal from room data), `room:exited` (spare, pass), `combat:hit` (its attack landed), `player:died`, `run:started` |
| Writes | `kingdom.guardians`, `kingdom.seals`, private slice `systems.guardian` (this generation's outcome per guardian), the guardian's damageable, the seal's interactable, scene objects |
| Reads | `SpawnDef` with `kind: 'guardian'` and the `seal-stone` prop from `world/rooms`, `ctx.entities.player` |

## The fight ([`brain.ts`](brain.ts), numbers in [`tuning.ts`](tuning.ts))

- It stands still for its intro (1.4 s), then circles the heir at about 6 m. Its first attack is always a charge (the fawn's a chain of two), even if the heir crowds it.
- **Charge:** paws the ground with its head down (0.9 s tell: red pulse, closing ring, the pose). The aim tracks the heir for the first 70%, then locks, so a dash to the side dodges it. A charge into a tree, a stone, a solid prop (bramble, log, crate, barrel; not pots) or the glade's edge **dazes** it. A smashed prop stops counting for 1.6 s (stars, shake): the opening to punish.
- **Antler sweep:** if the heir crowds it, a quick 0.6 s tell with the head wound back, then one wide hit in front: a shove for a quarter heart (the fawn's costs half). The stag's charge costs three quarters of a heart.
- It is heavy: hits barely move it. **Guard (QA H3):** outside an opening a hit only chips it (at most 0.25, whatever the weapon); dazed or recovering after an attack, it takes the full blow. So the fight is won by dodging and punishing, not by standing in front of it, and a better blade shortens it only through the openings.
- **Poise:** every 12 damage (fawn 10) breaks its poise and staggers it out of a wind-up; dash strikes and finishers (knockback 12+) count double. A charge is committed and won't stagger. A broken guard is answered: after the stagger it bounds back (0.6 s) and charges, and it can't be staggered again until that charge is done, so mashing can't stunlock it.
- **After a charge** it skids, blows and turns (the stag 1.6 s, the warier fawn 1.2 s), and 0.8 s longer when the charge missed: an opening for a heir back on their feet, and a bigger one for a heir who side-stepped.
- **Length:** [`fight.test.ts`](fight.test.ts) simulates a plain chase-and-swing heir in the real glade, and the heir can die. One who never dodges makes the stag (30 hp) kneel in 10-14 s (no items, the gauntlets, or blade and gauntlets), sees two charges and gets there with at least half their hearts, so a stranger always reaches the spare-or-slay choice. The margin is deliberate: QA's real non-dodger took more hits than the sim's and died at 12.1 s at full charge damage (#132). One who side-steps every other charge that would have hit (either phase) loses at most one heart. The fawn (30 hp, half-heart charges in pairs) lands about twice as many charges and kills a non-dodger with no items, but a half-dodger survives it and it lasts longer than the stag.
- **Yield:** the hit that takes it to 20% health or below (even an overkill) makes it **kneel** instead. It stops attacking, the outline goes and the antlers warm, and a pale ring shows round it. For 0.8 s nothing can hit it, so a combo's follow-through never slays it by accident.
- **Spare:** leave the glade (any door) while it kneels. Dying there does not count.
- **Slay:** one deliberate swing by the heir after the grace. Spells and other hits on a kneeling guardian are absorbed.
- **Contract this relies on:** melee swings and dash strikes resolve with `attackerId: 'player'`; spell hits must resolve with the spell's own `spell:attack.id` (never `'player'`). Otherwise a stray Ember bolt would slay a kneeling guardian.

## Memory ([`memory.ts`](memory.ts))

`kingdom.guardians[guardianId]` (`GuardianMemory`): `met` (generations), `fought` (generations that landed a hit), `spared`, `slain`, `lastOutcome`, `disposition`.

| Last outcome | Next heir meets | Disposition |
|---|---|---|
| none | the Old Stag, fighting | `wary` |
| `spared` or `passed` | the Old Stag, who steps aside and lets them by | `friendly` |
| `slain` | its fawn, fighting: warier (holds 8 m) and harder (faster tells, two charges in a row) | `hostile` |

- Once the stag is slain its fawn keeps the glade for good; a spared fawn is friendly in turn.
- Within the generation that resolved it: spared or passed, it rests aside; slain, the glade is empty.
- Walking past a friendly guardian into the room with the seal it keeps resolves it as `passed`.
- Guardian and seal ids are data: the guardian id is the spawn id (`old-stag`), the seal id is the prop id (`seal-stone`). [`SEAL_KEEPERS`](tuning.ts) says which guardian keeps which seal.

## The seal

The `seal-stone` prop gets an interactable (prompt "Break the seal"), enabled once this generation has resolved the seal's keeper (spared, slain or passed). Breaking it writes `kingdom.seals[sealId] = { broken, generation, heirName, outcome }`, saves, and emits `seal:broken`. world/ builds the stone; guardian/ adds a ring of light that brightens when it is ready.

## The seal-break cinematic (#71, [`cinematic.ts`](cinematic.ts), [`montage.ts`](montage.ts))

On the break guardian/ sends one `cinematic:request` (`seal-break:kneel`: camera/ pushes in on the stone, player/ kneels the heir), 0.7 s push, 6.5 s hold, 0.7 s return, skippable after 2 s (`skipAfterMs`). During the hold it stages the beats itself, timed in simulation steps like camera/:

| From | Beat |
|---|---|
| 0.7 s | Crack: lines of light run up the stone's face, the ring trembles (`fx:sound` `seal-crack`) |
| 1.5 s | Light: the ring bursts, a column rises and a wave runs across the ground (`seal-break`, shake, rumble) |
| 2.3 s | Montage: a diorama per room this family changed (`history[].changes`, each room once from its first state to its latest, the latest five), built from room data, flickering from its old state to its new one, with a caption naming the heir and generation |
| 6.6 s | Dioramas fade; the camera returns |

`cinematic:ended` for its id (on time or skipped) clears the stage; if no camera answers, it clears on time anyway. A seal broken in an earlier visit shows its spent look: cracks, no ring. `__game.sealShow` gives `ms` and the montage rooms.

## Combat hooks

The damageable id is `${roomId}:${guardianId}` (e.g. `guardian-glade:old-stag`); the `guardian:*` events carry the bare `guardianId` plus `roomId`. Display names are string keys by form: `guardian.old-stag`, `guardian.fawn`.


guardian/ owns the guardian end to end, so combat/ needs no special case:
- Its damageable is `{ id: 'roomId:spawnId', team: 'enemy', kind: 'enemy', subkind: 'old-stag' | 'fawn' }`; combat/ resolves hits and emits `enemy:hit` / `enemy:died` as for any enemy.
- The yield, the grace and the deliberate strike are all decided in `onHit` (combat/ calls it before its death check): it clamps health to at least 1 on the yield, restores health on an absorbed hit, and sets 0 on the slay. During the grace the damageable is unregistered.
- Its attacks are `enemy:attack` requests with its id; a charge keeps asking each step until `combat:hit` says it landed. Dash contact does not hurt it (combat/'s rule for every enemy but swarms).

## Debug

`__game.guardian` (id, form, disposition, state, health, kneelTime, hittable, position), `__game.seal` (`ready`, `broken`). Dev arena: `?room=guardian-glade&debug=1`, then `__game.do('spawnGuardian', id?, x?, z?)` and `__game.do('placeSeal', id?, x?, z?)` put a guardian or a seal in the current room if its data has none.

`fx:sound` cues: `guardian-paw` (charge tell), `guardian-snort` (sweep tell), `guardian-crash`, `guardian-kneel`, `guardian-fall`, `seal-crack`, `seal-break`.

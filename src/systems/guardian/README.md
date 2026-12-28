# guardian/ - owner #65 / #71

The seal guardians (the forest's Old Stag, D32, and the river's bridge troll, M3a), their memory of the family, and the seal stones.

Each guardian is keyed by its spawn id (`old-stag`, `troll`) and takes a form per id ([`memory.ts`](memory.ts) `formFor`): the stag or its fawn, the troll or nobody once it is slain. [`fighter.ts`](fighter.ts) gives index.ts one face over each form's brain, so the spawn, the yield, the spare, the slay and the seal run the same for every guardian.

| | |
|---|---|
| Emits | `guardian:encountered`, `guardian:fighting` (a fight starts or ends, for settings/'s pointer), `guardian:hunting`, `guardian:struck` (a blow hurt it: in full or a chip), `trees:shake`, `guardian:yielded`, `guardian:resolved` (with `seal: { id, broken }`, the seal it keeps, for hud/'s "the way is open"), `seal:broken`, `guardian:toll`, `npc:talked` (the troll), `pouch:spend` (its toll), `item:granted` (its gift, `source: 'gift'`), `cinematic:request` (its entrance, the seal, the gift), `bark:show` (the caption after a seal breaks, a barred seal's answer); like enemies/: `enemy:spawned`, `enemy:telegraph`, `enemy:attack`; `block:break` (a plank under the troll's slam); feel: `fx:shake`, `fx:impact`, `fx:rumble`, `fx:sound` |
| Consumes | `room:entered` (spawn the guardian, the seal and the toll post from room data), `pouch:spent` / `pouch:refused` (its toll request), `cinematic:skipped`, `cinematic:ended`, `room:exited` (spare, pass), `combat:hit` (its attack landed), `block:broken` (a broken plank is a gap to the troll), `player:died`, `run:started` |
| Writes | `kingdom.guardians`, `kingdom.seals`, private slice `systems.guardian` (this generation's outcome per guardian, and the wounds it left one with), the guardian's damageable, the seal's two interactables (`seal:<sealId>` to break it, `seal:<sealId>:barred` while its keeper bars it), the troll's talk (`<roomId>:npc:troll`) and toll post (`<roomId>:toll:<propId>`) interactables, scene objects |
| Reads | `SpawnDef` with `kind: 'guardian'` (and its `arena`), `plank` blocks and the `seal-stone` and `toll-post` props from `world/rooms`, `ctx.entities.player` |

## The fight ([`brain.ts`](brain.ts), numbers in [`tuning.ts`](tuning.ts))

- It stands still for its intro (1.4 s), then circles the heir at about 6 m. Its first attack is always a charge (the fawn's a chain of two), even if the heir crowds it.
- **Charge:** paws the ground with its head down (0.9 s tell: red pulse, closing ring, the pose). The aim tracks the heir for the first 70%, then locks, so a dash to the side dodges it. A charge into a tree, a stone, a solid prop (bramble, log, crate, barrel; not pots) or the glade's edge **dazes** it. A smashed prop stops counting for 1.6 s (stars, shake): the opening to punish.
- **Antler sweep:** if the heir crowds it, a quick 0.6 s tell with the head wound back, then one wide hit in front: a shove for a quarter heart (the fawn's costs half). The stag's charge costs three quarters of a heart.
- **Wounds (#748):** a guardian the heir walks out on keeps its wounds for as long as that heir lives (`wounds` in the private slice), and the next heir meets it whole. It is back at its post, with its guard up, so a blow at the door is a chip like any other. A stag left before or during its hunt still has it to come.
- It is heavy: hits barely move it. **Guard (QA H3):** outside an opening a hit only chips it (at most 0.25, whatever the weapon); dazed or recovering after an attack, it takes the full blow. So the fight is won by dodging and punishing, not by standing in front of it, and a better blade shortens it only through the openings.
- **Poise:** every 12 damage (fawn 10) breaks its poise and staggers it out of a wind-up; dash strikes and finishers (knockback 12+) count double. A charge is committed and won't stagger. A broken guard is answered: after the stagger it bounds back (0.6 s) and charges, and it can't be staggered again until that charge is done, so mashing can't stunlock it.
- **After a charge** it skids, blows and turns (the stag 1.6 s, the warier fawn 1.2 s), and 0.8 s longer when the charge missed: an opening for a heir back on their feet, and a bigger one for a heir who side-stepped.
- **Out of the trees** ([`hunt.ts`](hunt.ts), #636), the Old Stag only, once a fight. The blow that takes it to half health stops there (a stagger from 60% down does as well), and it bounds into a gap in the ring of trees, where nothing lands on it (`evades`). The glade goes dark (`dimAir`), the trees round it shake (`trees:shake`) and it is a black shape with two lit eyes. A strip on the ground shows where it will run: red ground filling between two edges for 1.5 s (1.2 s the second time), and for the last half second, when the aim is fixed, arrows that light one after another towards the heir. It charges through, a quarter heart, and skids to a stop just past them, open to full blows for 1.3 s and then 3 s (0.6 s and 1.6 s after a hit). The second charge comes from another side, later if the first one hit. Then the light is back.
  - The darkness doesn't show on the last quality step and reduced motion stills the trees, so neither is ever the only warning: the eyes and the strip ([`hunt-view.ts`](hunt-view.ts)) are unlit and carry it alone. Under the colour-safe palette the strip is blue.
  - [`lurkFor`](hunt.ts) picks the gap: 6 to 11.5 m from the heir with a clear run, on the sides or north, where its eyes face the camera. Before it warns, its eyes and its chest must be in the picture and clear of the HUD; if they aren't, or the heir runs up to the hedge, it moves on, twice at most. [`tests/stag-hunt.test.ts`](../../../tests/stag-hunt.test.ts) holds that at three screen sizes.
  - `guardian:hunting` is on from the bound to the light's return: world/ puts the arrows to the doors away. A death or leaving the glade ends it.
- **Length:** [`fight.test.ts`](fight.test.ts) simulates a plain chase-and-swing heir in the real glade, and the heir can die. One who never dodges makes the stag (30 hp) kneel in 14-20 s (no items, the gauntlets, or blade and gauntlets), and it costs them two of their three hearts at most over 63 different starts, so a stranger always reaches the spare-or-slay choice. The margin is deliberate: QA's real non-dodger took more hits than the sim's and died at 12.1 s at full charge damage (#132). One who side-steps every other charge that would have hit (either phase) loses about one heart, and one who dodges every charge wins soonest and loses nothing. The fawn (30 hp, half-heart charges in pairs) lands about twice as many charges and kills a non-dodger with no items, but a half-dodger survives it. It costs more hearts than the stag, though the stag now lasts longer.
- **Yield:** the hit that takes it to 20% health or below (even an overkill) makes it **kneel** instead. It stops attacking, the outline goes and the antlers warm, and a pale ring shows round it. For 0.8 s nothing can hit it, so a combo's follow-through never slays it by accident.
- **Spare:** leave the glade (any door) while it kneels. Dying there does not count. hud/'s chip says so: "Leave the glade to spare" (#518).
- **The look of it** ([`mercy.ts`](mercy.ts)), the same for every guardian: a pale gold outline that breathes, where the fighting one is a steady blue, over a pool of light with motes rising from it. All of it holds still under reduced motion. `guardian:yielded` carries where it knelt and which way it faces, so camera/ can clear the trees in front of it and world/ can take the goal star, and any door arrow over the choice, away until `guardian:resolved`.
- **Slay:** one deliberate swing by the heir after the grace. Spells and other hits on a kneeling guardian are absorbed.
- **Contract this relies on:** melee swings and dash strikes resolve with `attackerId: 'player'`; spell hits must resolve with the spell's own `spell:attack.id` (never `'player'`). Otherwise a stray Ember bolt would slay a kneeling guardian.

**Its body** ([`views.ts`](views.ts)) is `stagModel()` or `fawnModel()` from [`art/creatures`](../../art/creatures/stag.ts) on a rig of pivots: torso, neck, head, and a hip and a knee per leg. One material carries the red tell and the white flash over the whole hide; the antlers and eyes have their own, cold while it fights and warm once it won't. Both models are built on `run:started` and shared by every view, so a view never disposes them. A guardian between the camera and the heir fades like any other occluder, but all of it at once: the rig's root, the troll's too, sets `cutawayWhole`, so no solid neck, arm or outline is left in front of the heir. Its tell still shows on the faded body, and the closing ring never fades.

## The bridge troll ([`troll.ts`](troll.ts), numbers in [`tuning.ts`](tuning.ts) `TROLL`)

Old Tollan (40 hp) keeps the ruined bridge. Its spawn's `arena` is the deck, and the troll stays on it.

**Its body** ([`troll-body.ts`](troll-body.ts)) is the river kit's troll (`riverKit.troll()`), posed from the brain's state (`kitPose`: `heave` for the slam's wind-up, `lob`, `sweep`, `stuck`, `sit`, `fall`), eased between poses, with the kit's outline hull per mesh and its own copy of the skin material for the red tell and the white flash. The kit is a lazy chunk, and the code that poses it ([`troll-kit-body.ts`](troll-kit-body.ts)) loads with it: guardian/ asks for both on `run:started` and never imports either statically. A troll built before it arrives (or offline) wears the primitive stand-in and changes into the kit body when the chunk lands. [`troll-view.ts`](troll-view.ts) keeps what is the same for both: the tell ring, the landing ring, the boulder in the air, the mercy ring and the gift.

- **Guard:** it stands and watches until the heir steps onto the deck or strikes it, then waits 0.8 s and lumbers after them, holding them at club length (about 4.4 m).
- **Arrival hold** (#334): a heir who comes into the room off the deck with a move held, while the troll guards, finds the deck barred (thin walls just inside its edges, solid to the heir only, [`DECK_BAR`](tuning.ts)). The bars lift 0.25 s after the move is let go or turned back, or at once if the troll is struck or paid, so a held key never starts the fight by itself: the heir stops at the foot of the deck with Talk and the toll still open. `__game.guardian.held` says whether the bars are up. **Only within reach** (#436): the bars go up only when the arrival point is within `DECK_BAR.reach` of the troll (its talk reach and a metre: 8 m). The hold is there to leave the heir where they can talk or pay; a heir who comes in at the deck's far end (back from river-seal by the north door, the troll 17 m off) can do neither, so the deck is never barred to them and their step on to it starts the fight as any other.
- **Club slam** (heir at club length, or a hugging heir after two sweeps): 1.0 s tell with the club raised, a shadow and a closing red ring where it lands (`troll-heave`). The ring follows the heir for half the tell, then locks. The club lands 4.6 m out: half a heart, and a shockwave 3 m along the deck away from the troll. A plank within 0.6 m of the landing point breaks (`block:break`, `plank-break`). **A slam that misses sticks the club in the deck for 1.8 s** (`troll-stuck`): the big opening. It lands past a heir who hugs the troll, so crowding it is how a heir earns the stuck club.
- **Boulder lob** (heir 7 m or more away): it holds its ground and throws within 1.2 s. 0.8 s tell with a stone held up and a landing ring that tracks then locks (`troll-grunt`). The stone flies 0.7 s and lands on the ring for half a heart, whatever the heir did meanwhile. It is an area hit, not a projectile, so it can't be deflected. The 1.0 s recovery after the throw is an opening. An heir on the bank **beside** the deck gets boulders too, however near (#748): the club reached them over the low wall there, and their sword didn't reach it.
- **Sweep** (heir crowding it): 0.6 s tell with the arm wound back (`troll-snort`), a wide quarter-heart hit in front that shoves the heir sideways towards the rail. No opening after it. Its ring closes where the club lands, not round its feet, on the edge of what it can hit ([`sweep-ring.ts`](sweep-ring.ts), #610); the stag's and the fawn's do the same.
- **The river calls it** (#778, [`surge.ts`](surge.ts)): as the club sticks, a wave breaks down each side of the bridge, to say that now is the time to strike. It stands over the rails for the first club of a fight and for the first with half his health gone, and is a low swell for the others and with reduced motion. It keeps off the deck, hurts nobody, is over 0.15 s before the club comes loose, and sinks back over 0.3 s when he leaves the opening some other way, above all by yielding. The waves are `@art/kit/river/ebb`'s, loaded as the heir enters and drawn too small to see for three frames, so nothing is built in the fight. Without that chunk the club sticks without them.
- **Guard and poise** as the stag (QA H3): outside an opening a hit chips 0.25, and further guarded blows in the next 0.6 s glance off (so mashing can't kneel it before the stuck club matters). Every 14 damage that gets through breaks its poise and staggers it out of a wind-up; it steps back and answers at once, armoured, so it can't be stunlocked. The stuck club never staggers.
- **Saying so (#748):** `guardian:struck` tells whether a blow landed in an opening or was only a chip. After an heir's third chip on the troll, once a life and not once they have struck it open, hud/ shows "Wait for his club to stick, then strike."
- **Length:** [`fight.test.ts`](fight.test.ts) puts the same plain chase-and-swing heir on a stand-in deck ([`fixtures.ts`](fixtures.ts), until #269 lays out ruined-bridge). One who never dodges kneels it in 25-45 s (about 32, 29 and 28 s with no items, the gauntlets, and blade and gauntlets), sees two or more slams and a stuck club, and keeps at least half their hearts (#132's margin). One who dodges every other attack reaches the yield with a heart left.
- **Yield** at 20%: it sits down heavily and drops the club (`troll-sit`). **Spare** by stepping off the deck (or leaving the room) while it sits: only a step off counts, so a heir who brought it low from the bank must walk on and off. It gets up and steps aside to the deck's west rail. **Slay** with one deliberate swing after the 0.8 s grace (`troll-fall`). Spells and deflected bolts never slay (`attackerId` must be `'player'`).

### Meeting it (#278)

- **Talk:** interact while it guards or stands aside (prompt reach 7 m from its centre, so the heir talks from the bank without stepping on the deck). guardian/ emits `npc:talked { npcId: 'troll', roomId }` and story/ picks the line from the facts. Never while it fights, sits or falls.
- **Pay the toll:** the `toll-post` prop beside the deck's south end (world/ draws it, #284) gets a "Pay 30" prompt ([`TOLLS`](tuning.ts)), open while a wary troll still guards, unpaid this generation. Interact sends one `pouch:spend { requestId: 'toll:<roomId>:<generation>:<n>', coins: 30, reason: 'toll' }`; loot/ answers. On `pouch:spent`: `toll-coins`, `guardian:toll`, then `guardian:resolved` `paid`, and the troll steps aside to the west rail for this heir. On `pouch:refused` nothing is recorded and the troll answers (`npc:talked`). **Only interact pays** (#34 F4): an attack near the post never pays or starts talk; striking the troll or stepping on the deck starts the fight and closes the post.
- **Spare:** stepping off the deck while it sits resolves `spared` at that moment, and it says so at once (#34 F9): `troll-laugh`, `npc:talked`, hud/'s outcome line, and it gets up and steps aside.
- **The gift** ([`gift.ts`](gift.ts)): after a spare and a later heir let past, the next heir who comes within 4.5 m of the friendly troll gets `bridge-iron` once. One `cinematic:request` (`troll-gift`: 0.6 s push, 3.4 s hold, skippable after 1.2 s; the pins hide as for every cinematic, #146) frames the pair, with `troll-laugh`. It stops, turns to the heir and holds the iron out (0.4 s); the iron crosses to the heir (1.7 s) and lands (2.5 s): `gifted` is saved, then `item:granted` (`source: 'gift'`), then `npc:talked`. The line waits for the landing because story/ picks the gift's line only once `gifted` is true. A gift begun is always given, once: a skip grants it at once with its line, leaving the room grants it without one, and a reload before the landing plays the moment again. A kingdom reset mid-gift drops it.

| Last outcome | Next heir meets | Toll |
|---|---|---|
| none, or the heir fled or died | a wary troll, guarding | 30 |
| `paid` | a wary troll (story/ can name who paid: `trollPayer`) | 30 |
| `spared` | a friendly troll, standing aside | none |
| `spared`, then a later heir `passed` | the friendly troll, who gives its gift once | none |
| `slain` | no troll, ever again: no talk, no toll | none |

## Memory ([`memory.ts`](memory.ts))

`kingdom.guardians[guardianId]` (`GuardianMemory`): `met` (generations), `fought` (generations that landed a hit), `spared`, `slain`, `paid` (tolls), `gifted`, `lastOutcome`, `disposition`, and `deeds` (each generation's ending with its heir's name, oldest first, for lines that name them).

| Last outcome | Next heir meets | Disposition |
|---|---|---|
| none, or `paid` | the Old Stag, fighting (the troll: guarding, asking its toll) | `wary` |
| `spared` or `passed` | the Old Stag, who steps aside and lets them by | `friendly` |
| `slain` | its fawn, fighting: warier (holds 8 m) and harder (faster tells, two charges in a row) | `hostile` |

- Once the stag is slain its fawn keeps the glade for good; a spared fawn is friendly in turn.
- Within the generation that resolved it: spared or passed, it rests aside; slain, the glade is empty.
- Walking past a friendly guardian into the room with the seal it keeps resolves it as `passed`.
- Guardian and seal ids are data: the guardian id is the spawn id (`old-stag`, `troll`), the seal id is the prop id (`seal-stone`, `river-seal`). [`SEAL_KEEPERS`](tuning.ts) says which guardian keeps which seal.

## The seal

The `seal-stone` prop gets an interactable (prompt "Break the seal"), enabled once this generation has resolved the seal's keeper (spared, slain, paid or passed), or once the keeper is gone for good (a troll slain by any earlier heir, so a slayer who died before the seal never shuts it for the family; the later heir's seal record says `passed`, since they never met it). A keeper still there (the stag or its fawn, a spared or paid troll) bars the seal until each heir passes, pays, spares or slays it. The stag has no such hole: once slain its fawn keeps the glade and can be resolved. Breaking it writes `kingdom.seals[sealId] = { broken, generation, heirName, outcome }`, saves, and emits `seal:broken`. world/ builds the stone; guardian/ adds a ring of light that brightens when it is ready.

**A barred seal answers** (#436). While its keeper still bars it, the stone has its own prompt ("Try the seal", `seal:<sealId>:barred`). Interact shows a caption at the foot of the screen (`bark:show`, id `seal-barred`, no speaker, 4.5 s) with the barred door's knock (`fx:sound` `blocked`), at most once every 4.5 s of game time ([`SEAL_ANSWER`](tuning.ts)), so a mashed key says it once. The line is picked by keeper from [`SEAL_BARRED`](tuning.ts): `wary` for one the heir must face or pay (the troll: "Pay it, spare it or fell it"; the stag or its fawn: "Spare it or fell it"), `friendly` for one whose last ending was a spare or a heir let past, which only needs walking past (the troll, when the heir reached the seal by the ford). The stag's friendly line can't be seen today: the glade is the only way to its seal, and walking past a friendly keeper resolves it. A keeper with no entry gets the plain `seal.barred`.

## Its entrance (#635, [`entrance.ts`](entrance.ts), [`scenery.ts`](scenery.ts), [`title.ts`](title.ts))

A guardian that will fight comes on in one shot before it does. The Old Stag rises out of the mist, antlers first; its fawn stands with the shade of the slain stag behind it; Old Tollan leaps out of the river and over the rail. The name comes up near the end, and the hud, with the health bar, only after the shot.

| Who walks in | What plays |
| --- | --- |
| An heir of a family that has never met it | the full shot, about 2.7 s and 0.75 s back |
| A later heir | the end of it, from `short` |
| An heir who has met it, a reload into the room, a friendly guardian, `?skipIntro=1` | nothing |
| Any first meeting under reduced motion | one still picture, 1.9 s |

`entranceAt(form, ms)` is the whole shot as pure timing: the body's pose (worn through `GuardianView.enter`) and the set (mist, light, water, name). guardian/ asks for it with one `cinematic:request` (`guardian-entrance`, skippable after 0.35 s) and counts `ms` in game time, so a pause holds it. The fight waits until `cinematic:ended`; without a camera it starts 2 s after the shot is due to end. Everything on stage is drawn from the first frame, so no shader is built during the shot. `__game.guardian.entrance` is `{ kind, ms }` or null.

## How they fall (#637, [`fall.ts`](fall.ts))

The slaying strike is followed by one low shot (`guardian-fall`), with the hearts, the hints and the outcome held back until it is over.

| | Hits the ground | Comes to rest | |
|---|---|---|---|
| Stag, fawn | 1.15 s | 2.35 s | The forelegs give, it goes over with its head still up, and the head goes down last. The antlers go dark and flowers open round the body ([`bloom.ts`](bloom.ts)). |
| Troll | 1.3 s | 2.5 s | It slumps, tips on to its back, its arms drop, and its head rolls to one side. It stays on the boards. |

- **Length:** 4.4 s for a family's first, 2.9 s once they have slain that form before, and one still picture of 1.9 s with reduced motion, the body down from the start. A press skips it after 0.35 s, as with the entrances. `?skipIntro=1` leaves it out.
- **Which way** (`planFall`): as it goes over it turns, by the shorter way and as little as will do, so that its face is to the camera, and it goes over away from the heir. The troll stays along its deck. It lies like that until the heir leaves the room, and is gone after that.
- It goes down at the game's speed, like its shot, and stands still in a pause.
- **Its eyes** ([`lids.ts`](lids.ts)) shut as its head comes to rest.
- **Where from** (`planFall` too): within 70 degrees of south, its head nearer than its hips or in profile, with no tree in the way and the heir whole in the picture. A picture narrower than 16:9 is taken from further off. camera/ keeps whatever it does cut away cut until the shot ends.
- `guardian:resolved` is still sent at the strike, so nothing saved waits for the shot.

## The seal-break cinematic (#71, [`cinematic.ts`](cinematic.ts))

On the break guardian/ sends one `cinematic:request` (`seal-break:kneel`: camera/ pushes in on the stone, player/ kneels the heir), 0.7 s push, 6.5 s hold, 0.7 s return, skippable after 2 s (`skipAfterMs`). An heir closer than 1.6 m backs straight off as the push begins (`SEAL_STAND`), since the stone's steps are drawn wider than its collider and they knelt in them. The camera stands 10.8 m off, so the whole heir kneels in front of the light, and dark bands put the hearts and key hints away (`bands` in index.ts). During the hold it stages the beats itself, timed in simulation steps like camera/:

| From | Beat |
|---|---|
| 0.7 s | Crack: light shows through the seams from the rune outwards, the ring trembles (`fx:sound` `seal-crack`) |
| 1.5 s | Light: the stone bursts, its eight pieces hang in the air, turning, and a wave of light runs across the ground, the grass bowing before it and flowers opening behind it and birds going up ahead of it (`seal-break`, shake, rumble) |
| 2.6 s | One line at a time at the foot of the picture, over the light and never over the stone: a room this family changed, what became of it and since whom (`history[].changes`). Two at most, 2.3 s each: the latest from each of the last two heirs who changed any (`changedRooms`, `lineAt`). The band grows to hold a line of two rows, and large text stops growing where the longest would need three |
| 6.6 s | The pieces drop, last out first down, and lie as rubble (7.5 s, a small shake); the camera returns |

[`seal-view.ts`](seal-view.ts) cuts the pieces from world/'s own stone as the room opens ([`shards.ts`](shards.ts): its triangles split into the cells round eight seeds, each cut closed with a face) and swaps the stone's geometry for the stump while it is broken. Everything is drawn once, unlit, in the room's first four frames, so no shader is built at the blow. With reduced motion the pieces part gently and hang still, the flowers open together, and there is no wave and no birds.

**Where next (#215).** When the shot ends or is skipped, a caption says where to go (`bark:show` `seal-after`, 7 s). [`SEAL_NEXT`](tuning.ts) gives each seal its caption (none for the river seal, after which generation/ takes the heir home to tell the family, #803) and, for a seal with a way on beyond it, what in its room the light runs to, a block or a door. The river seal's is the castle `portcullis`: from 1.8 s two rails of light run from the seal to the gate (1.2 s), the gate's bars light up, and they stay lit for 7 s, then fade. A skip lights the whole way at once. A seal broken on an earlier visit shows none of it. The forest seal's is the west door to the river, whose frame lights up instead (#704); its caption names that door and the lit waystone (#334); while the river is shut (`RIVER_OPEN` false) it is the plain `seal.after` ([`sealCaption`](tuning.ts)). The river seal's crack plays its own `river-seal-crack` (#312, in [`audio/cues/troll.ts`](../audio/cues/troll.ts)) in place of `seal-crack`.

`cinematic:ended` for its id (on time or skipped) clears the stage; if no camera answers, it clears on time anyway. A seal broken in an earlier visit shows its spent look: the rubble and the flowers, no ring. `__game.sealShow` gives `ms` and the rooms it names; `__game.seal.way` gives the light's `run` and `glow`.

## Combat hooks

**Its body is solid** (#518). Each guardian has a cylinder collider of its `radius` in `Layer.enemy`, moved with the brain every step and removed once it falls, so the heir's walk stops at its edge, since walking collides with `Layer.enemy` (a dash drops that layer and still passes). It is the only collider on that layer: other enemies have no body, and the heir walks through them. [`keepOffHeir`](fighter.ts) eases out a body that ends a step inside the heir (a dash through it, a stag's charge ending on them, a sit), at most about 0.25 m a step (`PUSH_SPEED`), so it slides clear in a few frames rather than popping. A charge in progress runs through to hit. It only acts on a real overlap (more than 0.1 m): the heir's capsule stops about 1.72 m from the troll's centre and the push starts at 1.65 m, so a heir leaning on it can't shove it along the deck (`e2e/guardian-body.spec.ts` holds that).

The damageable id is `${roomId}:${guardianId}` (e.g. `guardian-glade:old-stag`); the `guardian:*` events carry the bare `guardianId` plus `roomId`. Display names are string keys by form: `guardian.old-stag`, `guardian.fawn`, `guardian.troll`.


guardian/ owns the guardian end to end, so combat/ needs no special case:
- Its damageable is `{ id: 'roomId:spawnId', team: 'enemy', kind: 'enemy', subkind: 'old-stag' | 'fawn' | 'troll' }`; combat/ resolves hits and emits `enemy:hit` / `enemy:died` as for any enemy.
- The yield, the grace and the deliberate strike are all decided in `onHit` (combat/ calls it before its death check): it clamps health to at least 1 on the yield, restores health on an absorbed hit, and sets 0 on the slay. During the grace the damageable is unregistered.
- Its attacks are `enemy:attack` requests with its id; a charge keeps asking each step until `combat:hit` says it landed. Dash contact does not hurt it (combat/'s rule for every enemy but swarms).

## Debug

`__game.guardian` (id, form, disposition, state, health, kneelTime, hittable, position; for the troll also `kitBody`, `ring`, `boulder`, `slams`, `stuckClubs`, `floor`), `__game.surge` (`warm`, `t` or null when it is down, `great`, `crest`), `__game.toll` (`coins`, `open`, `pending`, `gifting`), `__game.seal` (`ready`, `broken`). Dev arena: `?room=guardian-glade&debug=1`, then `__game.do('spawnGuardian', id?, x?, z?)` and `__game.do('placeSeal', id?, x?, z?)` put a guardian or a seal in the current room if its data has none. `spawnGuardian('troll', 0, 8)` in `?room=ruined-bridge` uses the room's deck, or a 5 by 22 m stand-in while the room is a stub.

`fx:sound` cues: `guardian-paw` (charge tell), `guardian-snort` (sweep tell), `guardian-crash`, `guardian-kneel`, `guardian-fall`, `seal-crack`, `seal-break`. The troll: `troll-heave` (slam tell), `troll-grunt` (lob tell), `troll-snort` (sweep tell), `troll-slam`, `troll-stuck`, `troll-sit`, `troll-fall`, `plank-break`, `toll-coins` (toll paid), `troll-laugh` (spared, the gift). The troll's are its own sounds (#312, in [`audio/cues/troll.ts`](../audio/cues/troll.ts)), as is the river seal's `river-seal-crack`.

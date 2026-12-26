# combat/ - owner #5

Hit resolution, health, hearts, knockback, invulnerability frames, death, dash-smash. Shares owner with enemies/ but is a separate folder so player-vs-pot and enemy-vs-player rules live in one place.

| | |
|---|---|
| Emits | `combat:hit`, `player:damaged`, `player:healed`, `player:died`, `enemy:hit`, `enemy:died`, `breakable:smashed`, `gift:blocked` (the family shield turned a blow), `fx:impact` with it |
| Consumes | `player:attack`, `spell:attack` (magic/'s bolt bursts, team player; ids in `spare` are left alone), `deflect:attack` (a caster's bolt the heir sent back, team player), `enemy:attack` (melee swings and projectiles touching the heir), `player:dash` (starts a dash-smash), `player:dash-ended` (contact check at the final dash spot), `run:started` (refill hearts), `room:entered` (walking home into the village refills hearts, #213, once per trip past the rooms next to it, so a hop out and back doesn't, #239), `magic:changed` (`mods.maxHearts` on top of the base 3), `heal:request` (heals up to the max: the willow band) |
| Writes | `kingdom.gift.left` (saved on each blow turned), `Damageable.health` / `.maxHealth`, `ctx.run.hearts`, `ctx.run.maxHearts` |
| Reads | `ctx.entities.damageables`, `ctx.entities.player` (`dashing`, `controllable`, `position`), `ctx.settings.damageTaken` (applied to damage on the heir only) |

Rules ([`rules.ts`](rules.ts))
- Teams: the heir hits enemies and neutral breakables; enemies hit only the heir.
- **Dash-smash:** while `player.dashing`, any breakable the heir's body touches takes 1 damage and any swarm critter (#57) pops outright, once per target per dash, bursting along the dash direction. Dash contact does not hurt other enemies. player/ and world/ should not detect dash contact themselves.
- **I-frames:** the heir ignores enemy attacks while dashing, for 1 s after taking a hit, and while not `controllable`.
- **The family shield** (`kingdom.gift`, #589) turns the next whole blow of half a heart or more (`SHIELD_MIN`, measured before the damage-taken assist): no hearts lost, `combat:hit` with amount 0, the usual push and i-frames, one fewer left. It thuds, and breaks like wood on the last. Lighter hits (a swarm's nip, the old stag's and the troll's sweeps) go past it as an ordinary hurt.
- Knockback: `HitInfo.direction` is a unit vector away from the hit (biased along the swing) for bodies, and the swing or dash direction for breakables. `knockback` is a speed in m/s; owners apply it in `onHit`.
- Hearts can be fractional: the damage-taken assist scales damage on the heir (0.5 makes a hit cost half a heart), so hud/ should draw half hearts rather than round. At 0 the heir takes no hits at all (no `player:damaged`, no i-frames).
- **Max hearts** are the base 3 plus `HeirMods.maxHearts` (the heartwood acorn, in quarter hearts: +0.5, +0.75, +1). An acorn granted mid-run raises the max and gives the new part straight away (`player:healed`); later heirs start full at the new max.
- Owners of damageables (player/, enemies/, world/) only react via `onHit` / `onDeath`; they never emit hit or death events themselves.
- A damageable with `soak` is asked how much of a hit gets through before its health is taken (a tank's boat, #570), so `combat:hit` and `enemy:hit` carry what the hit really cost.
- An enemy whose `onHit` returns `'shrugged'` took the damage without staggering; its `enemy:hit` then carries `shrugged: true`.
- `sourceId` / `attackerId` is `player` (sword swings and dash strikes only), a spell burst's `spell:attack.id` (`ember#n`), a returned bolt's `deflect:attack.id` (`deflect:room:spawn#n`) (never `player`: guardian/ treats `player` on a yielded guardian as a deliberate killing blow), an enemy id (`room:spawn`), or a projectile id (`room:spawn#n`).

Debug: `__game.do('damagePlayer', n)` (ignores i-frames), `__game.do('healPlayer', n)`, `__game.invulnerable`.

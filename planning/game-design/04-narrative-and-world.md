# 04 Narrative and world

## Does it need a story? (P6-01)

Yes, as small as possible and told through the world. It changes what the player wants: to see what changed, and to reach the treasure. The persona tires of Hades' world never changing, where the story lives in dialogue rather than in places (P2-03). Here the world is the narrative.

## Setting (P6-02, P6-03)

A storybook fantasy kingdom where time passes visibly between lives. Every deed is carved into the land, and the oldest creatures remember your whole family.

**The one weird rule:** places remember. Walls keep scorch marks for 200 years; a room briefly echoes ancestors' footsteps. Long-lived beings such as trolls (who live 1,000 years) act as living memory.

## Tone (P6-04)

Warm, bright, a little bittersweet. Zelda: Wind Waker meets Hades' family warmth, with Adventure's simplicity. **Avoid grimdark and gore**, even where the genre makes it easy.

## Story spine: the founder's oath (P6-05)

1. Once upon a time, a founder sealed the kingdom's greatest treasure to protect it.
2. Every day, the family told the story.
3. But one day, an heir set out to find it.
4. Because of that, the kingdom began to remember.
5. Because of that, old creatures took sides.
6. Because of that, each generation reshaped the land.
7. Until finally, an heir broke the last seal and found the founder's real treasure was the family's history.
8. And ever since then, the kingdom has told their story.

## Characters

- **Protagonist: the family line** (P6-06). Each heir wants the treasure; the family needs to understand what it leaves behind. Arc: treasure-seekers become keepers of the kingdom's memory (P6-08).
- **Heirs** (P6-09): generated with family resemblance (shared face, colours) and a small trait; the player may rename them. No look editor (D7).
- **Antagonist** (P6-07): time and the kingdom itself (decay, evolving monsters), plus the seal guardians who test the family's worth. No villain.

## Harmon circle across generations (P6-08)

| Step | In the game | Delivery |
|---|---|---|
| You | The heir at home | Play |
| Need | The founder's oath | Play (chest note) |
| Go | Leave the village | Play |
| Search | The regions | Play |
| Find | The seals | Play + seal cinematic |
| Take | The treasure | Play + cinematic |
| Return | The chronicle | Between-run screen |
| Change | The family becomes the kingdom's memory | Ending |

## Structure and delivery (D21)

- **Salience-based storylets** (P6-11): small authored story bits fire when the world state matches them, like Hades' reactive lines, but keyed to places and generations. The opt-in runtime AI may rewrite their wording only (D4, D10).
- **Delivery mix** (P6-10): ~60% environmental (places changing) · ~25% short in-play lines from NPCs and witnesses · ~10% between-run chronicle · ~5% seal-break cinematics. No long cutscenes.

## Choice (P6-12)

Deeds (spare or slay, open or break, where you died) change which authored states places move to and how guardians treat the family. **One ending**, reached through a kingdom that looks different for every family. Players can see the effects. "Spare" needs a combat mechanic, for example a guardian yields at low health and the heir walks away or strikes.

## Narrative budget (P6-14)

| Asset | Amount |
|---|---|
| Text lines (storylets, barks, chronicle) | ~1,500 |
| Seal-break cinematics (in-engine camera moves) | 4 |
| Voice | None |
| Portraits | None |

Papers Please precedent: tiny assets carrying many outcomes. Text is cheap for agents; review time is the cost.

## Reactivity: the game is paying attention (P6-16)

1. The troll your father spared lets you pass.
2. Your last heir's grave holds their relic, and an NPC mentions how they died.
3. The chest your grandfather filled is waiting.

## Discovery (P6-15, P6-25)

- **Nobody misses:** the inherited chest, the first changed place, the seals.
- **Missable:** hidden ancestor stashes, guardian backstories, rare generational states that need unusual deeds.
- Rusher sees seals, guardians and big changes. Explorer sees stashes, witness stories, rare states. Completionist sees the full chronicle and the new dynasty.

## Harmony (P6-13)

Explore is also the theme. The deliberate tension: the mechanics reward pushing on for loot, the story says what you leave matters more. Push-or-bank is that tension made playable.

## Runtime AI boundaries (D4, D5, D10)

- The game is complete on authored rules and build-time text.
- The opt-in in-browser model writes dialogue, lore and descriptions, and chooses place changes from authored states under authored rules.
- It never invents places, creatures, items or quests, and never runs factions.
- Marketing must not promise AI-driven magic or encounters to everyone.

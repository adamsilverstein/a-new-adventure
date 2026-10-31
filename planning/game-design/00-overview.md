# A New Adventure: one-page design

*Interview complete 2026-10-28 (sittings 1-6). Decisions are numbered D1-D40 in [10-decision-log.md](10-decision-log.md); open items O1-O12 in [11-open-questions.md](11-open-questions.md).*

## Pitch

> An action roguelite where every death passes the sword to your heir, and the kingdom remembers everything your family did. (D26)

Long form: a 2.5D fantasy crawl through a perilous kingdom in search of a legendary treasure sealed in a hidden chamber. Each death passes a generation. Castles crumble or rise, monsters evolve, the troll your father spared still guards the bridge, and the chest your grandfather filled is waiting.

## The most important thing (P10-09)

**The kingdom remembers.** Every system exists to show the player what their family changed. And dashing and smashing must be fun before anything else is built (O11: "make sure the game is SUPER FUN").

## Essential experience

Enter an unknown space, battle some meanies, find treasure (P1-03). Curiosity, then adrenaline, then delight. At death: curiosity about what changed, pride in what you left, a little sadness.

## Pillars (D6)

| Pillar | Refuses |
|---|---|
| **The kingdom remembers** | World resets, rerolls, save-scumming (one save per kingdom) |
| **Every corner hides treasure** | Empty filler, loot confetti. *Least certain pillar (P10-05): drop it if finds feel routine in playtests* |
| **Magic is found or earned, never bought** | Shops, stat points, skill trees |

Aesthetics (D7): **discovery** and **fantasy** primary; challenge serves discovery (D9); expression is a non-goal.

## Hook and anchor

- **Anchor:** roguelite combat in a fantasy dungeon. Store tags: Roguelite, Action RPG (P2-05).
- **Hook:** the kingdom remembers, across generations (P2-06). Optional in-browser AI adds live dialogue and place changes for players who opt in (D5, D10).
- Two conventions changed, no more: a persistent world, and continuity through the family line (P2-09).

## Persona

A roguelite regular, 25-40, who owns Hades, Rogue Legacy and Dead Cells and follows streamers. Plays 30-60 minute sittings of 3-4 chained runs, 6-10 hours a week. Motivations: challenge, power, discovery. Not for: the player who wants to hand-tune builds (P2-11).

## Five-second clip (P1-13)

**Grandfather's chest.** An heir opens a dusty chest in a torchlit dungeon. A flicker shows grandfather (same face, older) hiding the sword in the same room. Back in the present, the sword glows as the heir lifts it.

## At a glance

| | |
|---|---|
| Core verb | Explore (D14) |
| Toy | Dash and smash (P3-15) |
| Loop | Room 30-90 s -> run 10-15 min -> generation (D15) |
| Repeated choice | Push on or bank it (P3-14) |
| Death | Cheap; unbanked loot stays where you fell as a relic (D18) |
| Scope | Medium: village + 4 regions + sealed chamber, ~70 rooms, 8-12 hours (D20) |
| Story | Told by the world through salience storylets; text only (D21) |
| Art | Medium-poly 3D, fixed three-quarter camera, modular kits (D22) |
| Engine | Three.js + TypeScript + Vite + Rapier (D23) |
| Platform | Browser first, free; Steam port when it feels ready (D2) |
| Team | Solo director (~6 h/week) leading agent teams (D1) |
| Gate | Prototype with 3 strangers: go / pivot / stop (D25) |

## Documents

[01 Core loop](01-core-loop.md) · [02 Challenge and progression](02-challenge-and-progression.md) · [03 Macro structure](03-macro-structure.md) · [04 Narrative and world](04-narrative-and-world.md) · [05 Feel, art, audio](05-feel-art-audio.md) · 06 Multiplayer (not applicable: single player, P3-16) · [07 Production plan](07-production-plan.md) · [08 Market and business](08-market-and-business.md) · [09 Risks and assumptions](09-risks-and-assumptions.md) · [10 Decision log](10-decision-log.md) · [11 Open questions](11-open-questions.md) · [12 Transcript](12-interview-transcript.md) · [13 Prototype brief](13-prototype-brief.md) · [14 M2 brief](14-m2-brief.md) · **[15 M3 brief](15-m3-brief.md)** · [16 Art readability](16-art-readability.md)

## A note on confidence

From phase 3 on, most answers were the interviewer's recommended option, picked by the designer from a multiple-choice question. They are recorded at medium or low confidence. Several (P5-03, P5-06, P5-07, P5-09, P6-01, P9-04, P10-04, P10-09) were inferred from earlier answers and not asked directly. The prototype is where they get tested (P10-06).

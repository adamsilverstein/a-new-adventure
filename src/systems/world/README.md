# world/ - owner #4

Greybox village (family house, a few streets) and ~8 linked rooms, doors and transitions, wordless onboarding (pots, pot corridor with a weak enemy, dash gap, cracked wall with a hidden chest). Places breakables and chests.

**Shared data:** `rooms/` is the room format and data. It is the only part of any system that other systems may import (generation/, loot/, enemies/ read it). Change `rooms/types.ts` only additively, and say so in your PR.

| | |
|---|---|
| Emits | `room:entered` (with `spawn`), `room:exited`, `door:opened`, `chest:opened`, `wall:broken` |
| Consumes | `run:started` (enter the start room) |
| Writes | `ctx.entities.currentRoomId`, `ctx.run.roomsVisited`, `kingdom.room(id).visited` and `.cleared`, breakable damageables, chest interactables, static colliders |
| Reads | `kingdom.room(id).stateId` (chosen by generation/), `kingdom.inheritedChest.opened` |

Notes
- One room is loaded at a time, centred on the origin. Rooms are room-local coordinates; see `rooms/types.ts`.
- Door tells: when the room behind a door is in a non-base state, render its `tell` on the door. Shape and value, not hue alone.
- The bank prop is a marker only; loot/ registers its interactable. The inherited chest emits `chest:opened` with `kind: 'inherited'`; generation/ fills it.
- Debug: `__game.do('enterRoom', id, doorId?)`, `__game.roomState`.

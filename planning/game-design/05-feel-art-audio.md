# 05 Feel, art and audio

## Feel (P8-01, P8-12, P8-14)

- **Snappy, bouncy, crunchy.** Instant dash, a little bounce in movement, crunchy smashing with pieces flying. Closest reference: Hades' dash with Zelda's pot smashing.
- Input to visible response **under 50 ms** (about 3 frames at 60 fps).
- Idle: the heir looks around and touches the family heirloom.
- **Hardest feel problem:** dash, attack and smash chaining smoothly against enemies at the angled camera. It is right when testers dash-smash for fun unprompted. This is the first thing polished (P9-06).

## Juice stack for a dash-smash (P8-04)

1. Hit-stop, 2-4 frames
2. Small camera shake
3. Debris physics
4. Coin spray with magnet pickup
5. Crunch sound plus a pitch-varied coin jingle
6. Pad rumble
7. A scuff or scorch mark that **persists in the world**: the kingdom remembers, even here

## Camera and input (P8-02, P8-03)

- **Fixed three-quarter overhead camera**, following the player and framing each room, like Hades. Makes rooms easy to read and author; needs cutaway walls so the player is never hidden.
- **Gamepad first** (browser Gamepad API), with keyboard and mouse as a fallback that still has to feel good, since many browser players have no pad. Controller-complete for Steam Deck.

## Art direction (D22)

- **Medium-poly 3D, not too chunky** (P8-07). The designer rejected the cheaper chunky low-poly option.
- Agent-generated, designer-curated.
- Built from **per-region modular kits** plus **one shared humanoid rig** with age variants and retargeted animations. That is the only way the ~210 room-states and heir variants fit (P8-08, RC-8a).
- Family resemblance from a shared head and colour palette; age from hair, beard and posture (O5).
- Proposed forbidden word: **gritty** (matches the warm tone). Reference image still to choose (O6).
- **Biggest technical risk** (P9-03): the AI 3D pipeline (generation, cleanup, rigging, consistency). Spike it in prototype week with one heir and three age variants. Fallback: lower poly.

## Readability (P8-09)

| Element | Distinguished by |
|---|---|
| Heir | Warm rim light, family-colour cape |
| Enemies | Cool outline, red tell flash before attacking |
| Pickups | Glow and bob |
| Hazards | One shared pattern |
| Background | Lower contrast |

Shape and value carry information, never hue alone.

## First five seconds (P8-06)

The heir, a pot, a door and the angled kingdom. A screenshot reads as "action RPG roguelite".

## HUD and UI (P8-05, P8-11)

- Minimal and diegetic: hearts, a carried-loot pouch that visibly fills, a generation number.
- Separate screens: map, family tree or chronicle, settings.
- All text in string tables from day one (cheap now, localisation later).

## Audio (P8-10)

- **Signature: the heirloom chime.** A short music-box motif when something an ancestor left is found or recognised. It changes key per generation.
- Music: village theme, exploration layer, combat layer; stems mixed by game state.
- AI-generated (P0-11); streamer-safe, no licensed tracks.

## Streamability (P8-13)

Visible family history: generation and ancestors on screen, graves viewers remember, chat tracking "the troll your dad spared". Every run is a mini story.

## Accessibility (P8-15), all designed in from the prototype

- Remappable controls (pad and keyboard)
- Colour-blind-safe information
- Text scaling and subtitles for all barks
- Assist options: damage-taken and game-speed sliders

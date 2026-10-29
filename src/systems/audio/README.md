# audio/ - owner #52 (engine), #66 (chime and sound set), #67 (music)

The one AudioContext, the mixer, every sound cue and (from #67) the music. All synthesised with WebAudio in the repo, no downloaded assets.

| | |
|---|---|
| Emits | none |
| Consumes | `fx:sound`, `settings:changed` (`volume`, `musicVolume`, `sfxVolume`), `cinematic:started` / `cinematic:ended` (duck the music), `room:entered`, `guardian:encountered` / `guardian:resolved` (music layers). #66 adds `stash:opened` (heirloom chime) |
| Writes | nothing persisted; slice `systems.audio` if music position ever needs saving |
| Reads | `ctx.settings` volumes, `ctx.entities.player.position` (pan), `ctx.time.elapsed` (coin ladder), `ctx.entities.damageables` (live enemies, for the combat layer), `world/rooms` (room areas) |

## Playing a sound

Emit `fx:sound` from any system:

```ts
ctx.bus.emit('fx:sound', { cue: 'crunch', position: at, strength: 1 });
```

- `cue` is a catalogue id below. An unknown id logs one warning and plays nothing.
- `position` pans the sound left or right of the heir (up to 0.6 at 10 m); leave it out for UI sounds, which play centred.
- `strength` scales loudness, 1 as designed, capped at 1.2.
- Pitch variation is the cue's own (`jitter`, `ladder`), so emitters never pass pitch.

juice/ maps its feel recipes to cues (`recipes.ts`), so most gameplay sounds need no new emit: react to the gameplay event in juice or add a recipe there.

## Cue catalogue

Defined in [`cues.ts`](cues.ts). Add new cues there and list them here.

| Cue | Bus | Sound | Played by |
|---|---|---|---|
| `crunch` | sfx | noise burst plus a falling sine thump | pot smash, enemy death |
| `boom` | sfx | long low noise and sine drop | wall broken |
| `thud` | sfx | short triangle knock | chip, enemy hit, landing |
| `whoosh` | sfx | rising band-passed noise | dash |
| `hurt` | sfx | falling square sting | heir damaged or dies |
| `jingle` | sfx | two pings a fifth apart; climbs a semitone per pickup within 0.6 s, up to an octave | coin picked |
| `sparkle` | sfx | three high sine glints | coins dropped |

Every cue but `jingle` varies pitch by up to 8% each play.

## Mixer

```
music -> duck -\
sfx -----------+-> master -> limiter -> speakers
ui ------------/
```

| Bus | Level | For |
|---|---|---|
| `master` | `volume` | everything |
| `music` | `musicVolume`, times 0.35 while a cinematic plays | #67's layers |
| `sfx` | `sfxVolume` / 0.9 | gameplay cues, the heirloom chime (it plays during the chest cinematic, so it must not sit on the ducked music bus) |
| `ui` | `sfxVolume` / 0.9 | menu and HUD sounds |

The `/ 0.9` trim keeps M1's loudness at the default `sfxVolume` of 0.9. Pan is equal-power with a +3 dB make-up, so a centred cue is exactly as loud as in M1. [`render.ts`](render.ts) proves it: the M1 cues render sample-identical through the old and new code.

- **Voice limit:** 24 cues at once. A 25th cuts the oldest (fast fade), so the newest hit always sounds.
- **Unlock:** the context is created and resumed on the first key or pointer press (browser autoplay rules). Before that, and without WebAudio, `fx:sound` still counts but plays nothing.
- **Ducking:** nested cinematics hold the duck until the last one ends.

## Music (#67)

[`music/`](music/) plays one score, a lullaby waltz in D major (16 bars of 3/4 at 76 bpm, about 38 s a pass), as four stems on one clock:

| Stem | Instruments | Up when |
|---|---|---|
| `base` | soft detuned pad, round bass | always (0.8 village, 0.7 forest, 0.6 guardian) |
| `village` | music box tune, waltz plucks on beats two and three | in the village; 0.45 under a fight |
| `forest` | harp rolling the chord in eighths, a breathy flute every two bars | in the forest; 0.45 under a fight, 0.25 in a guardian fight |
| `combat` | frame drum on one and three, offbeat shaker, eighth-note root ostinato | live enemies in the heir's room, or a guardian fight |

- **State** comes from `room:entered` (the room's `area`), live enemy damageables in the heir's room (polled each frame), and `guardian:encountered` / `guardian:resolved`. Gains are pure (`layerGains` in `music/layers.ts`). Fights fade in fast (0.15 s time constant) and out slowly (1.2 s); places crossfade over about a second.
- **Variety:** the tune changes over a three-pass cycle (theme, an octave up, a sparse breath), so it repeats exactly only every two minutes or so.
- **Clock:** `music/sequencer.ts` schedules 0.4 s ahead from `frame()`. All stems share one event list, so they cannot drift; after a stall (a hidden tab) the whole score skips ahead to the next note together.
- **Cost:** notes are not built for stems that have been silent for 5 s or while the music bus is at 0. A shared room reverb (convolver) gives the warmth. Rendering offline takes about 7-10% of real time on one core.
- **Level:** about -24 LUFS at the default volumes, under the effects. Ducking and the slider stay on the music bus.
- **Listening:** play the game and press any key (audio unlocks on the first gesture), or render clips with `node src/systems/audio/tools/render-music.mjs <out-dir>` (MP3 with ffmpeg, WAV without). `__game.music` shows `{ playing, state, targets, gains, scheduled, pass, beat }`.

## Adding to it (wave 2)

- **New cue (#66):** add a `CueDef` to `CUES` in `cues.ts` with its bus, jitter and a `play(synth, t, pitch, gain)` built from `synth.tone` and `synth.noiseBurst`, or from raw nodes on `synth.ac` connected to `synth.out` (anything longer, like the chime, can live in its own file and be spread into `CUES`). Use `ladder` for rising runs. Add a row to the table above.
- **Music (#67):** put the layers under `audio/music/`. Build them in `engine.whenReady((ac, mixer) => ...)`, which runs once the context exists (after the first gesture), connect to `mixer.bus('music')` and set your own layer gains; the slider and ducking stay on the bus above them. Drive them from `index.ts` on game-state events.
- **Hearing it:** `__game.do('playCue', 'crunch')` in the console plays any cue after one key press. `node src/systems/audio/tools/render-wav.mjs <out-dir> [--before <ref>]` renders the catalogue to WAV (and a before/after against an older ref's juice sounds); extend its `HITS` for new cues.

## Debug

`__game.audio`: `{ state, counts: {crunch, ...}, sounded, voices, maxVoices, stolen, unknown: [], buses: {master, music, sfx, ui, ducked} }`. `counts` rises per request; `sounded` only when the cue reached the speakers. `__game.do('playCue', id)` plays a cue.

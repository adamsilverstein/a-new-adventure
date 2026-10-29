# audio/ - owner #52 (engine), #66 (chime and sound set), #67 (music)

The one AudioContext, the mixer, every sound cue and (from #67) the music. All synthesised with WebAudio in the repo, no downloaded assets.

| | |
|---|---|
| Emits | none |
| Consumes | `fx:sound`, `settings:changed` (`volume`, `musicVolume`, `sfxVolume`), `cinematic:started` / `cinematic:ended` (duck the music), and the moments in [Cues audio/ plays itself](#cues-audio-plays-itself). #67 adds the game-state events that pick music layers |
| Writes | nothing persisted; slice `systems.audio` if music position ever needs saving |
| Reads | `ctx.settings` volumes, `ctx.entities.player.position` (pan), `ctx.time.elapsed` (coin ladder, minGap), `ctx.kingdom.get().generation` (the chime's key) |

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

Defined in [`cues/`](cues/), one file per family (`impacts`, `combat`, `world`, `chime`, `ui`). Add new cues there and list them here. Hear them all in `docs/pr-media/66/catalogue.mp3` (start times in `catalogue.txt`).

| Cue | Bus | Sound | Played by |
|---|---|---|---|
| `smash-pot` | sfx | ceramic shards over a small thump | juice/, pots and other unknown breakables |
| `smash-crate` | sfx | hollow wooden knock and splinters | juice/, crates and barrels |
| `smash-stone` | sfx | low crack and gravel | juice/, stone props that are not walls |
| `smash-bramble` | sfx | crackle of dry snaps and a leafy swish | juice/, brambles |
| `smash-log` | sfx | soft dull give and a crumble | juice/, rotten logs |
| `crunch` | sfx | crunch with a falling puff | juice/, enemy death |
| `boom` | sfx | long low rubble and raining gravel | juice/, walls |
| `thud` | sfx | short knock | juice/, a chipped wall, a landing |
| `hit` | sfx | punchy knock with a bright edge | juice/, enemy hit |
| `whoosh` | sfx | airy swoosh | juice/, dash |
| `hurt` | sfx | falling sting with a sour second | juice/, heir damaged or dies |
| `jingle` | sfx | two pings a fifth apart; climbs a semitone per pickup within 0.6 s, up to an octave | juice/, coin picked |
| `sparkle` | sfx | three high glints | juice/, coins dropped |
| `swing` | sfx | short swell of cut air | audio/, `player:attack` |
| `rusher-tell` | sfx | rising throbbing growl | audio/, `enemy:telegraph` from a rusher |
| `caster-tell` | sfx | two beating sines rising | audio/, `enemy:telegraph` from a caster |
| `caster-shot` | sfx | quick falling zap | audio/, `enemy:projectile` |
| `swarm-buzz` | sfx | fast wing beats rising over 0.7 s; strength is the share of the swarm alive | enemies/, each swarm group tell |
| `ember-cast` | sfx | fiery swoosh over a warm rising tone | audio/, `spell:cast` |
| `ember-burn` | sfx | low roar and crackle | audio/, `spell:attack` with `burns` |
| `guardian-call` | sfx | the Old Stag's deep throbbing bellow | audio/, `guardian:encountered` |
| `guardian-yield` | sfx | two low tines falling a minor third, a breath | audio/, `guardian:yielded` |
| `door` | sfx | short creak, then the thunk of it closing | audio/, `door:opened` |
| `chest-open` | sfx | lid creak, latch, a small rising sparkle | audio/, `chest:opened` |
| `bank` | sfx | a cascade of coins, then a warm bell chord | audio/, `loot:banked` |
| `heirloom-chime` | sfx | the family motif on a music box, in this generation's key | audio/, see below |
| `seal-break` | sfx | rubble, then the chime's tines rising two octaves over a swelling chord, in this generation's key | audio/, `seal:broken` |
| `ui-open` / `ui-close` | ui | two tines rising / falling a fifth | audio/, `game:paused` and `screen:opened` / `game:resumed` and `screen:closed` |
| `ui-move` | ui | one soft tine | free for settings/ and hud/ (`fx:sound` without a position) |

The dash `whoosh` sits about 8 dB above M1's on purpose: M1's was nearly inaudible under the smash. Keep it there when balancing music against effects.

Juice cues and `swing` vary pitch a little each play (`jitter`); tines and the chime never do. Each cue has a `maxLength` (tail included), and some a `minGap` that drops repeats: the chime (2.5 s), `bank`, the guardian and the seal.

### The heirloom chime

Sol, mi, la, sol, then up to the high do, on a synthesised music box (a sine tine with inharmonic overtones and a pluck), landing on a soft low fifth and a breath of pad. About 3 s. Generation 1 plays it in C; each heir is a fifth from their parent (C, G, D, A, E, B, F#...), folded to within a fifth of C so it stays in the music box's range, and generation 13 is back in C (`chimeKey` in `cues/chime.ts`). It plays when something an ancestor left is found or recognised: the inherited chest and the stash chest (after the lid's creak), `stash:opened`, `relic:recovered` and `note:shown`. A chest that also shows a note chimes once. Hear generations 1-4 in `docs/pr-media/66/heirloom-chime.mp3`.

### Cues audio/ plays itself

Sounds that are not a juice/ feel recipe are triggered in [`triggers.ts`](triggers.ts) from gameplay events, so the emitters need no changes: `player:attack`, `spell:cast`, `spell:attack`, `enemy:telegraph` (rusher and caster; swarms send their own `swarm-buzz`), `enemy:projectile`, `door:opened`, `chest:opened`, `stash:opened`, `relic:recovered`, `note:shown`, `loot:banked`, `guardian:encountered`, `guardian:yielded`, `seal:broken`, `game:paused`, `game:resumed`, `screen:opened`, `screen:closed`. Don't also emit `fx:sound` for these, or they play twice.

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

The `/ 0.9` trim keeps M1's loudness at the default `sfxVolume` of 0.9. Pan is equal-power with a +3 dB make-up, so a centred cue is exactly as loud as in M1. #52 proved it by rendering the M1 cues sample-identical through the old and new code; #66 then redesigned them, keeping each moment within about 2 dB of M1 except the dash (+8 dB, M1's was nearly inaudible).

- **Voice limit:** 24 cues at once. A 25th cuts the oldest (fast fade), so the newest hit always sounds.
- **Unlock:** the context is created and resumed on the first key or pointer press (browser autoplay rules). Before that, and without WebAudio, `fx:sound` still counts but plays nothing.
- **Ducking:** nested cinematics hold the duck until the last one ends.

## Adding to it (wave 2)

- **New cue:** add a `CueDef` to the right file in `cues/` with its bus, jitter, `maxLength` and a `play(synth, t, pitch, gain)` built from the `Synth` helpers (`tone`, `swell`, `noiseBurst`, `ticks`, `tine`, `tremolo`, `lowpass`), or from raw nodes on `synth.ac` connected to `synth.out` with sources handed to `synth.schedule`. Use `ladder` for rising runs, `minGap` for moments that can fire twice, `keyed` to follow the generation's key. Add a row to the table above. The e2e check renders every cue at full volume and fails if one clips or outruns its `maxLength`.
- **Music (#67):** put the layers under `audio/music/`. Build them in `engine.whenReady((ac, mixer) => ...)`, which runs once the context exists (after the first gesture), connect to `mixer.bus('music')` and set your own layer gains; the slider and ducking stay on the bus above them. Drive them from `index.ts` on game-state events.
- **Hearing it:** `__game.do('playCue', 'crunch')` in the console plays any cue after one key press. `node src/systems/audio/tools/render-wav.mjs <out-dir> [--before <ref>]` renders the M1 moments, the whole catalogue and the chime in four keys (with `--before`, also the moments through an older ref's juice sounds), saved as MP3 when ffmpeg is installed.

## Debug

`__game.audio`: `{ state, counts: {crunch, ...}, sounded, voices, maxVoices, stolen, unknown: [], buses: {master, music, sfx, ui, ducked} }`. `counts` rises per request; `sounded` only when the cue reached the speakers. `__game.do('playCue', id)` plays a cue; `__game.do('measureCues')` (dev and Playwright builds) renders every cue offline and returns its peak and length.

# audio/ - owner #52 (engine), #66 (chime and sound set), #67 (music)

The one AudioContext, the mixer, every sound cue and (from #67) the music. All synthesised with WebAudio in the repo, no downloaded assets.

| | |
|---|---|
| Emits | none |
| Consumes | `fx:sound`, the music's state events (`room:entered`, `room:exited`, `enemy:spawned`, `enemy:died`, `guardian:*`, `player:died`, `run:started`), `settings:changed` (`volume`, `musicVolume`, `sfxVolume`), `cinematic:started` / `cinematic:ended` (duck the music), and the moments in [Cues audio/ plays itself](#cues-audio-plays-itself). |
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

Defined in [`cues/`](cues/), one file per family (`impacts`, `combat`, `guardian`, `world`, `chime`, `moments`, `ui`). Add new cues there and list them here. [`catalogue.test.ts`](catalogue.test.ts) fails if any system emits a cue id the catalogue lacks. Hear them all in `docs/pr-media/66/catalogue.mp3` (start times in `catalogue.txt`).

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
| `guardian-paw` | sfx | the charge tell: two heavy hoof scrapes, then a rising huff and growl (about 0.6 s), loud and low so it reads over a fight | guardian/, charge telegraph |
| `guardian-snort` | sfx | the sweep tell: a sharp snort and an antler rattle | guardian/, sweep telegraph |
| `guardian-crash` | sfx | a heavy wooden crash and splinters | guardian/, a charge ending against a tree or the edge |
| `guardian-kneel` | sfx | a soft fall to its knees, a long breath, two low tines falling a minor third | guardian/, the yield (spare or slay opens) |
| `guardian-fall` | sfx | a heavy body falling, a sinking groan, one dark tine | guardian/, the killing blow |
| `troll-heave`, `troll-slam`, `troll-grunt`, `troll-snort`, `troll-stuck`, `troll-sit`, `troll-fall`, `plank-break` | sfx | placeholders: the stag's cues pitched down, until the river sound pass (#283) | guardian/, the troll's slam, lob and sweep tells, slam, stuck club, sit and fall; a plank its slam breaks |
| `toll-coins`, `troll-laugh` | sfx | placeholders: the bank's coins and the stag's call, pitched down, until #283 | guardian/, the toll paid at the troll's post; the troll laughing as it is spared and as it gives its gift |
| `seal-crack` | sfx | stone splitting and a thin rising shimmer | guardian/, the crack beat of the seal break |
| `door` | sfx | short creak, then the thunk of it closing | audio/, `door:opened` |
| `chest-open` | sfx | lid creak, latch, a small rising sparkle | audio/, `chest:opened` |
| `bank` | sfx | a cascade of coins, then a warm bell chord | audio/, `loot:banked` |
| `heirloom-chime` | sfx | the family motif on a music box, in this generation's key | audio/, see below |
| `seal-break` | sfx | rubble, then the chime's tines rising two octaves over a swelling chord, in this generation's key | guardian/, the light beat of the seal break (1.5 s in) |
| `ui-open` / `ui-close` | ui | two tines rising / falling a fifth | audio/, `game:paused` and `screen:opened` / `game:resumed` and `screen:closed` |
| `ui-move` | ui | one soft tine | free for settings/ and hud/ (`fx:sound` without a position) |
| `fallen` | sfx | the heirloom motif slowed, an octave down and in minor, settling on a low minor third; in this generation's key | audio/, `player:died`, 0.35 s after the hurt sting |
| `new-heir` | sfx | do-mi-sol-do rising, a high shimmer and a warm chord; in the new generation's key | audio/, `generation:started` (the generation card) |
| `room-clear` | sfx | two soft toms falling away, then sol resolving up to do | audio/, the last `enemy:died` in a room, 0.5 s after the crunch; not in the guardian's room |
| `heal` | sfx | a warm rising fifth under three climbing tines | audio/, `player:healed` |
| `coin-glint` | sfx | one faint high glint | audio/, every 2.8 s while dropped coins lie within 7 m of the heir, until the last is picked up, the room is left or the heir falls |
| `blocked` | sfx | a dull, short wooden knock | emitted by world/ for blocked exits (#209) |

The dash `whoosh` sits about 8 dB above M1's on purpose: M1's was nearly inaudible under the smash. Keep it there when balancing music against effects.

Juice cues and `swing` vary pitch a little each play (`jitter`); tines and the chime never do. Each cue has a `maxLength` (tail included), and some a `minGap` that drops repeats: the chime (2.5 s), `bank`, the guardian and the seal.

### The heirloom chime

Sol, mi, la, sol, then up to the high do, on a synthesised music box (a sine tine with inharmonic overtones and a pluck), landing on a soft low fifth and a breath of pad. About 3 s. Generation 1 plays it in C; each heir is a fifth from their parent (C, G, D, A, E, B, F#...), folded to within a fifth of C so it stays in the music box's range, and generation 13 is back in C (`chimeKey` in `cues/chime.ts`). It plays when something an ancestor left is found or recognised: the inherited chest and the stash chest (after the lid's creak), `stash:opened`, `relic:recovered` and `note:shown`. A chest that also shows a note chimes once. Hear generations 1-4 in `docs/pr-media/66/heirloom-chime.mp3`.

### Cues audio/ plays itself

Sounds that are not a juice/ feel recipe are triggered in [`triggers.ts`](triggers.ts) from gameplay events, so the emitters need no changes: `player:attack`, `spell:cast`, `spell:attack`, `enemy:telegraph` (rusher and caster; swarms send their own `swarm-buzz`), `enemy:projectile`, `enemy:died` (the room's last), `door:opened`, `chest:opened`, `stash:opened`, `relic:recovered`, `note:shown`, `loot:banked`, `loot:dropped` / `loot:picked` (the glint), `guardian:encountered`, `player:healed`, `player:died`, `generation:started`, `game:paused`, `game:resumed`, `screen:opened`, `screen:closed`. Don't also emit `fx:sound` for these, or they play twice.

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

## Music

[`music/`](music/) plays a slow lullaby waltz on marimba and mbira (3/4, 84 BPM, a 16-bar loop of about 34 s) written as note data in [`score.ts`](music/score.ts). It opens on the heirloom motif, quotes it again in bar 15, and plays in the generation's key (`chimeKey`, read once per loop), so the chime sits inside the music. On odd loops the tune rests for the first half, so it breathes over a 15-minute run.

Five stems run on one `Sequencer` clock, each with its own gain, and the mix goes through a fixed +6 dB lift (`MUSIC_TRIM`, #219) on its way to the music bus:

| Stem | Sound |
|---|---|
| `pad` | a soft bed under the bar's chord, like a bowed bar: a sine and a quiet octave, slow to bloom |
| `melody` | the tune on an mbira: tine modes, a thumb click and the buzzers' rattle |
| `waltz` | marimba oom-pah-pah, the root on the low bars |
| `explore` | rippling marimba arpeggio in eighths, a high mbira echo every other bar |
| `combat` | frame drum, tom, shaker eighths and a low marimba bass, in three bar patterns with a fill closing each four-bar phrase (a marimba run at bars 8 and 16) |

The instruments are modal (D48, #255): each bar or tine is a few sine partials at its own, mostly inharmonic ratios, the higher ones dying faster, plus a short noise strike that a harder touch brightens. Low bars ring longer than high ones. Notes land up to 12 ms late and vary a little in touch, as a player would. Each stem has a fixed place left to right, and the whole mix plays in a small wooden room: a convolver over about 1.3 s of warm, decaying stereo noise generated at start-up (`ROOM_WET`), so nothing is downloaded or pre-rendered.

Game state only moves stem gains, so stems never drift: a stem that fades in rejoins on the shared beat, and a stem at zero isn't scheduled at all. [`director.ts`](music/director.ts) reads the state from events, and [`mix.ts`](music/mix.ts) maps it to levels:

| State | pad | melody | waltz | explore | combat |
|---|---|---|---|---|---|
| village (and castle) | 0.8 | 1 | 0.9 | 0 | 0 |
| forest | 0.8 | 0.35 | 0 | 1 | 0 |
| enemies alive | 0.8 | x0.6 | 0.5 (village) | as area | 1 |
| guardian fight | 1 | 0 | 0 | 0.6 | 1 |
| fallen, until the next run | 0.6 | 0 | 0 | 0 | 0 |

- Area comes from `room:entered` (`RoomDef.area`); enemies from `enemy:spawned` / `enemy:died`, cleared on `room:exited`; the guardian fight from `guardian:encountered` (not when friendly) until `guardian:yielded` or `guardian:resolved`; mourning from `player:died` until `run:started`. Cinematics duck the whole music bus (see Mixer).
- Drums come in with a 0.15 s time constant (well inside a second); other stems rise over about 1.5 s and leave over about 2.5 s.
- A fight starting (#256) comes in on an accent on the next eighth (frame drum and a marimba chord at full strength), then a bar or so of toms and marimba climbing the chord into the next downbeat, where the loop picks up. When the last enemy in a room dies (the director passes `cleared`), the loop stops where it's been scheduled to, a soft tom roll swells over the half second to the `room-clear` cue, and the drums fade from there (`CLEAR_HANDOVER`). Leaving mid-fight just fades them.
- The music starts with the context on the first key or pointer press. `frame()` schedules 0.3 s ahead; with the music bus at zero nothing is scheduled. If frames stop (a background tab), the clock skips ahead to the next beat instead of playing the backlog.
- Cost: scheduling takes about 0.05 ms of main-thread time per frame (`__game.music.updateMs`); the synthesis runs on the audio thread. Offline, 30 s of a forest fight renders in about 2.1 s on an M-series Mac (about 7% of one core), up from 1.4 s before the #255 instruments and room.

## Adding to it (wave 2)

- **New cue:** add a `CueDef` to the right file in `cues/` with its bus, jitter, `maxLength` and a `play(synth, t, pitch, gain)` built from the `Synth` helpers (`tone`, `swell`, `noiseBurst`, `ticks`, `tine`, `tremolo`, `lowpass`), or from raw nodes on `synth.ac` connected to `synth.out` with sources handed to `synth.schedule`. Use `ladder` for rising runs, `minGap` for moments that can fire twice, `keyed` to follow the generation's key. Add a row to the table above. The e2e check renders every cue at full volume and fails if one clips or outruns its `maxLength`.
- **More music:** new stems go in `score.ts` (`STEMS`, `SCORE`), their voice in `music/instruments.ts`, their levels in `mix.ts`. A new area or state goes in `MusicState` and `director.ts`.
- **Hearing it:** `__game.do('playCue', 'crunch')` in the console plays any cue after one key press. `node src/systems/audio/tools/render-wav.mjs <out-dir> [--before <ref>]` renders the M1 moments, the whole catalogue and the chime in four keys (with `--before`, also the moments through an older ref's juice sounds); `--music` renders a short music tour. `node src/systems/audio/tools/render-pack.mjs <out-dir> [--only 01,08] [--prefix after-]` renders the listening pack (#219): every music state, a run tour, cues over the music through the real mixer, the catalogue with each cue's peak, the chime, and a fight from first spawn to `room-clear` (13). Samples are saved as MP3 when ffmpeg is installed.

## Debug

`__game.audio`: `{ state, counts: {crunch, ...}, sounded, voices, maxVoices, stolen, unknown: [], buses: {master, music, sfx, ui, ducked} }`. `__game.music`: `{ state, gains (targets), levels (now), beat, loop, key, notes, skipped, updateMs }`. `counts` rises per request; `sounded` only when the cue reached the speakers. `__game.do('playCue', id)` plays a cue; `__game.do('measureCues')` (dev and Playwright builds) renders every cue offline and returns its peak and length.

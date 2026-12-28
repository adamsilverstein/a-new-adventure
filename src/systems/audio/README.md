# audio/ - owner #52 (engine), #66 (chime and sound set), #67 (music)

The one AudioContext, the mixer, every sound cue and (from #67) the music. Built in code with WebAudio, except the cues marked *recorded* below, which play real recordings under CC0 or free-use terms (#474, D49; see [Recorded samples](#recorded-samples)). Since #262 the music and the musical cues are played on modelled guitars (plucked strings, `strings.ts`) in one shared hall.

| | |
|---|---|
| Emits | `audio:waiting` (at `game:ready` and on each change: whether the sound still waits on a key, click or tap), `audio:music-failed` (the music's code failed to load, #485) |
| Consumes | `fx:sound`, the music's state events (`room:entered`, `room:exited`, `enemy:spawned`, `enemy:died`, `guardian:*`, `player:died`, `run:started`), `settings:changed` (`volume`, `musicVolume`, `sfxVolume`), `cinematic:started` / `cinematic:ended` (duck the music), `room:entered` (a music or sample load that failed tries again, #485, #525), `player:died` and `run:started` (footsteps stop and start), and the moments in [Cues audio/ plays itself](#cues-audio-plays-itself). |
| Writes | nothing persisted; slice `systems.audio` if music position ever needs saving |
| Reads | `ctx.settings` volumes, `ctx.entities.player.position` (pan) and `.velocity`, `.dashing`, `.controllable` (footsteps), world/'s `ROOMS` (the area, for the music and the ground underfoot), `ctx.time.elapsed` (coin ladder, minGap), `ctx.kingdom.get().generation` (the chime's key), and the first pad's buttons (`navigator.getGamepads`) while the sound waits on a gesture: each fresh press tries to start it (#418) |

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

Defined in [`cues/`](cues/), one file per family (`impacts`, `combat`, `guardian`, `world`, `chime`, `moments`, `steps`, `ui`). Add new cues there and list them here. [`catalogue.test.ts`](catalogue.test.ts) fails if any system emits a cue id the catalogue lacks. Hear them all in `docs/pr-media/66/catalogue.mp3` (start times in `catalogue.txt`).

| Cue | Bus | Sound | Played by |
|---|---|---|---|
| `smash-pot` | sfx | *recorded:* a clay pot breaking (code-built until it loads: ceramic shards over a small thump) | juice/, pots and other unknown breakables |
| `smash-crate` | sfx | *recorded:* a wooden crate breaking (code-built until it loads: hollow wooden knock and splinters) | juice/, crates and barrels |
| `smash-stone` | sfx | *recorded:* a brick dropped on bricks and small stones crumbling (code-built until it loads: low crack and gravel) | juice/, stone props that are not walls |
| `smash-bramble` | sfx | *recorded:* small dry branches snapping (code-built until it loads: crackle of dry snaps and a leafy swish) | juice/, brambles |
| `smash-log` | sfx | *recorded:* a dull wooden knock, an old trunk splitting and a crumble (code-built until it loads: soft dull give and a crumble) | juice/, rotten logs |
| `crunch` | sfx | *recorded:* three takes, frozen celery breaking, bones (foley) crunching and a hard candy bitten (code-built until they load: a crunch with a falling puff; as written, softer and lower, dry with splinters) | juice/, enemy death |
| `boom` | sfx | *recorded:* gravel falling over a brick dropped and slowed (code-built until it loads: long low rubble and raining gravel) | juice/, walls |
| `thud` | sfx | *recorded:* a short wooden knock (code-built until it loads) | juice/, a chipped wall, a landing |
| `hit` | sfx | *recorded:* a wooden knock over a leather thump, three takes (code-built until they load: a punchy knock with a bright edge, a heavier duller blow, a glancing crack) | juice/, enemy hit |
| `whoosh` | sfx | *recorded:* a scuff and a stick swished through the air (code-built until it loads: an airy swoosh) | juice/, dash |
| `hurt` | sfx | *recorded:* a punch and a sour second on the guitar, F and G flat (code-built until it loads: a falling sting with a sour second) | juice/, heir damaged or dies |
| `jingle` | sfx | *recorded:* a small clink of coins; climbs a semitone per pickup within 0.6 s, up to an octave (code-built until it loads: two pings a fifth apart) | juice/, coin picked |
| `sparkle` | sfx | three high glints | juice/, coins dropped |
| `swing` | sfx | *recorded:* a wooden stick swung through the air, three takes (code-built until they load: short swells of cut air) | audio/, `player:attack` |
| `rusher-tell` | sfx | rising throbbing growl | audio/, `enemy:telegraph` from a rusher or, until it has its own sound, a tank |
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
| `troll-heave` | sfx | the slam's 1 s tell: the club heaved up, its haft creaking, over a long straining growl rising (#283) | guardian/, slam telegraph |
| `troll-slam` | sfx | a deep boom of club on deck, the planks cracking, a rattle, and the river slapping up under the bridge | guardian/, the slam landing |
| `troll-grunt` | sfx | the lob's tell: a short effortful grunt and the scrape of a boulder lifted | guardian/, lob telegraph |
| `troll-snort` | sfx | the sweep's tell: a wet, fluttering snort and a short growl | guardian/, sweep telegraph |
| `troll-stuck` | sfx | the club stuck in the deck: the haft groaning as it's wrenched at, splinters, an annoyed grunt | guardian/, a missed slam |
| `troll-sit` | sfx | the deck taking its weight, a long grumbling breath out, and two low guitar notes falling a minor third | guardian/, the yield (spare or slay opens) |
| `troll-fall` | sfx | a sinking groan, a crash on the deck, water thrown up from the river, one dark low guitar note | guardian/, the killing blow |
| `troll-laugh` | sfx | a slow, low laugh: four "hoh"s, each a little lower | guardian/, the troll laughing as it is spared and as it gives its gift |
| `toll-coins` | sfx | coins counted out into a big palm, the pouch closing, a satisfied hum | guardian/, the toll paid at the troll's post |
| `plank-break` | sfx | a sharp crack, splinters, and the pieces dropping into the river | guardian/, a weak plank the slam breaks |
| `river-seal-crack` | sfx | the seal's stone splitting with the river rushing into the gap and bubbling up, under the rising shimmer | guardian/, the crack beat of the river seal's break |
| `seal-crack` | sfx | stone splitting and a thin rising shimmer | guardian/, the crack beat of the seal break (the river seal plays `river-seal-crack`) |
| `door` | sfx | *recorded:* a short creak, then the thunk of a wooden door closing (code-built until it loads) | audio/, `door:opened` |
| `chest-open` | sfx | *recorded:* the latch and a creaking lid; the found item's notes or the heirloom chime follow (code-built until it loads: lid creak, latch, a small rising sparkle) | audio/, `chest:opened` |
| `item-found` | sfx | do, sol and re rolled up the guitar in stacked fifths, one music-box tine landing on top; in this generation's key | audio/, `item:granted` from a chest or shrine (0.6 s after the lid) or a gift; an ancestor's item has the chime instead |
| `bank` | sfx | a cascade of coins, then a warm chord strummed slowly on the nylon guitar | audio/, `loot:banked` |
| `heirloom-chime` | sfx | *recorded:* the family motif on the santoor, in this generation's key (code-built music box until it loads) | audio/, see below |
| `seal-break` | sfx | rubble, then the chime's tines rising two octaves over a swelling chord, in this generation's key | guardian/, the light beat of the seal break (1.5 s in) |
| `ui-open` / `ui-close` | ui | two tines rising / falling a fifth | audio/, `game:paused` and `screen:opened` / `game:resumed` and `screen:closed` |
| `ui-move` | ui | one soft tine | free for settings/ and hud/ (`fx:sound` without a position) |
| `continue` | ui | a low do picked on the nylon guitar with sol pinched above it, damped short; in the new heir's key | audio/, `run:continue` (Continue pressed on the veil after a fall) |
| `fallen` | sfx | *recorded:* the heirloom motif slowed, an octave down on the clarinet, its end bent into freygish with a sob, over a low open fifth on the guitar and a faint high violin; in this generation's key (code-built until the music's instruments load: the motif in minor on the nylon guitar, settling on a low minor chord swelling in) | audio/, `player:died`, 0.35 s after the hurt sting |
| `new-heir` | sfx | do-mi-sol-do picked up the guitar, a twelve-string shimmer and a warm chord swelling under; in the new generation's key | audio/, `generation:started` (the generation card) |
| `room-clear` | sfx | two soft toms falling away, then sol resolving up to do on the guitar over a low do | audio/, the last `enemy:died` in a room, 0.5 s after the crunch; not in the guardian's room |
| `heal` | sfx | a rising fifth picked low under three climbing twelve-string notes | audio/, `player:healed` |
| `coin-glint` | sfx | one faint high glint | audio/, every 2.8 s while dropped coins lie within 7 m of the heir, until the last is picked up, the room is left or the heir falls |
| `blocked` | sfx | a dull, short wooden knock | emitted by world/ for blocked exits (#209) |
| `step-earth` | sfx | a boot on packed earth: a dull thump and a short scuff; left and right takes; low priority | audio/, the heir running in the village |
| `step-leaf` | sfx | the forest floor: a muffled thud under a rustle of dry leaves; left and right takes; low priority | audio/, the heir running in the forest |
| `step-gravel` | sfx | shingle on the river's bank: small stones shifting underfoot; left and right takes; low priority | audio/, the heir running by the river |
| `step-stone` | sfx | flagstones: a dry, short tap of a boot heel; left and right takes; low priority | audio/, the heir running in the castle (no rooms there yet) |

The dash `whoosh` sits about 8 dB above M1's on purpose: M1's was nearly inaudible under the smash. Keep it there when balancing music against effects.

Every cue rings a little in the shared hall (see Mixer); the musical ones (`wet`: the chime, the seal break, the moments, the bank, the chest) send more, so they sound like the band answering.

Juice cues and `swing` vary pitch a little each play (`jitter`); tines and the chime never do. The three heard hundreds of times a run (`swing`, `hit`, `crunch`) also have three takes each (`variants`, #258): the engine plays a different take from the last one every time, on top of the jitter. Each cue has a `maxLength` (tail included), and some a `minGap` that drops repeats: the chime (2.5 s), `bank`, the guardian and the seal.

### The heirloom chime

Sol, mi, la, sol, then up to the high do, landing on a low fifth, on a hammered dulcimer: an Indian santoor (#474, D49). Each note is one of three recorded strikes (D4, G#4 and G#5, from batchku's CC0 India Santoor pack), pitched to the note by playback rate, in the music box's register. About 3.4 s. Until all three strikes have loaded it plays the code-built music box (a sine tine with inharmonic overtones and a pluck, a soft low fifth and a breath of pad), so no note is ever stretched from a far strike. No note moves more than 10.5 semitones: the high do in F sharp (generation 7), from the G#5. A cimbalom was the pick in #434, but no free recording of a real one with clean single notes was found; the one first used was a synth patch. Generation 1 plays it in C; each heir is a fifth from their parent (C, G, D, A, E, B, F#...), folded to within a fifth of C so it stays in the music box's range, and generation 13 is back in C (`chimeKey` in `cues/chime.ts`). It plays when something an ancestor left is found or recognised: the inherited chest and the stash chest (after the lid's creak), `stash:opened`, `relic:recovered` and `note:shown`. A chest that also shows a note chimes once. Hear generations 1-4 in `docs/pr-media/66/heirloom-chime.mp3`.

### Footsteps

One step per 1.7 m run (`STEP_LENGTH`, the heir's walk cycle), so about four a second at full speed, the first half a stride after setting off. They stop at once when the heir stands still or moves slower than 2 m/s (a shove), dashes, is out of the player's hands (`controllable` false: the card, a cutscene) or has fallen, and hold their place while the game is paused. The ground is the room's area, since rooms carry no finer surface data: earth in the village, leaves in the forest, shingle by the river, stone in the castle. A plank bridge or a shallow ford sounds like the rest of its room.

They are the catalogue's only low-priority cues (`priority: 'low'`), so they sit under everything else:

- They are written about 20 dB under a `hit` and 10 dB under a `swing`, and the trigger asks for them at full strength, so `playCue('step-earth')` and the renders play them as the game does (#416).
- While any other cue is sounding they play at half that again.
- With all 24 voices in use a step is dropped, not played, and a sounding step is the first voice cut to make room for another cue.

### Cues audio/ plays itself

Sounds that are not a juice/ feel recipe are triggered in [`triggers.ts`](triggers.ts) from gameplay events, so the emitters need no changes: `player:attack`, `spell:cast`, `spell:attack`, `enemy:telegraph` (rusher and caster; swarms send their own `swarm-buzz`), `enemy:projectile`, `enemy:died` (the room's last), `door:opened`, `chest:opened`, `stash:opened`, `relic:recovered`, `note:shown`, `item:granted`, `loot:banked`, `loot:dropped` / `loot:picked` (the glint), `guardian:encountered`, `player:healed`, `player:died`, `generation:started`, `run:continue`, `game:paused`, `game:resumed`, `screen:opened`, `screen:closed`. Footsteps come from the heir's own movement, read every frame. Don't also emit `fx:sound` for these, or they play twice.

## Recorded samples

Since #474 (D49) sixteen cues play recordings: fifteen from effects family A of the #434 listening pack (dry and woody), `swing`, `hit`, `smash-pot`, `whoosh`, `jingle`, `chest-open`, `hurt` and `door`, then the rest of the impacts (`smash-crate`, `smash-stone`, `smash-bramble`, `smash-log`, `crunch`, `boom`, `thud`), and the heirloom chime, which plays the santoor (see [The heirloom chime](#the-heirloom-chime)).

- **Sources and credits:** [`samples/sources.ts`](samples/sources.ts) lists every recording (title, author, page, licence, where to fetch it) and how each sample is cut from them. audio/ registers the list with `@core/credits` in init, and the pause menu's Credits section shows it. Only CC0 or free-for-any-use recordings, and nothing from an audio generation model. A recording ships only with an entry there: `samples/samples.test.ts` fails otherwise.
- **Files:** [`samples/files/`](samples/files/), mono 96 kbps MP3s, 212 KB for the twenty-four. Each is built by `node scripts/run.mjs src/systems/audio/tools/build-samples.ts` (needs ffmpeg and unzip; it fetches the recordings once into `.cache/audio-sources/`): the layers cut, trimmed, pitched and placed, the sharpest peaks limited (6 dB; 10 for the coin and the door and 14 for the pot, whose spikes otherwise clip at the loudest settings), then faded out (0.7 s for the santoor notes, which still ring when cut) and peaked at -1 dBFS (the third swing at -3.4, so it sits with the other two).
- **Loading:** the engine starts fetching the files when it is made and decodes them on the context after the first gesture ([`samples/bank.ts`](samples/bank.ts)), trimming any silence the encoder left in front. A cue whose sample hasn't decoded yet, or never will (no WebAudio decode, a failed fetch), plays its code-built sound, so nothing waits on the files. A file that fails to fetch or decode tries again on the next `room:entered`, on the music's loader and cap: up to 3 tries in all, never two at once (#525). The debug hook's `samples` counts the decoded ones.
- **Playing:** an unpitched cue's `play` calls `s.sample(t, id, gain, pitch)` first and returns if it played. A recipe with a `note` is a pitched sample: a pitched cue calls `s.note(t, ids, midi, gain)` directly, not `s.sample`, and it plays any note from the nearest one once all of `ids` have loaded, falling back to the code-built sound when it returns false (as `heirloom-chime` does). The cue's pitch spread, ladder and takes work as before: pitch is the playback rate.
- **Levels:** `samples/gains.ts` sets each cue's `SAMPLE_GAIN` so the recording sounds about as loud as the code-built cue did (within 1.5 dB, RMS over the part within 30 dB of the peak). The pot sits 1.5 dB under its match so it never clips at the loudest settings (`audio.spec.ts`), and so does each impact whose recording is spikier than its code-built cue: no sample cue plays above 0.9, so the stone sits 6.5 dB under its match, the wall 7.9, the crunch 2 to 5, the log and the thud about 3. `node src/systems/audio/tools/render-samples.mjs <out-dir>` prints both levels and the gain that matches, and writes the before and after listening pack.
- **Length:** a recording runs longer than the synthesis did, so these cues' `maxLength` went up (the pot to 1 s, the door to 1.15 s). The sample at the bottom of the cue's pitch spread still fits; the unit test checks it.

## Mixer

```
music -> duck -\
sfx -----------+-> master -> limiter -> speakers
ui ------------/      ^
 (each, a little) -> hall
```

| Bus | Level | For |
|---|---|---|
| `master` | `volume` | everything |
| `music` | `musicVolume`, times 0.35 while a cinematic plays | #67's layers |
| `sfx` | `sfxVolume` / 0.9 | gameplay cues, the heirloom chime (it plays during the chest cinematic, so it must not sit on the ducked music bus) |
| `ui` | `sfxVolume` / 0.9 | menu and HUD sounds |

The `/ 0.9` trim keeps M1's loudness at the default `sfxVolume` of 0.9. Pan is equal-power with a +3 dB make-up, so a centred cue is exactly as loud as in M1. #52 proved it by rendering the M1 cues sample-identical through the old and new code; #66 then redesigned them, keeping each moment within about 2 dB of M1 except the dash (+8 dB, M1's was nearly inaudible).

- **Hall (#262):** one convolver over a 3.4 s dark stone hall built in code (`space.ts`: pre-delay, a dozen early reflections, a tail that darkens as it decays). Each bus sends to it after its slider (`HALL_SEND`: music 0.42, sfx 0.08, ui 0.06), so the music and the effects sound like one place, and a cue's `wet` sends more of itself (`mixer.send`). The cue measurements render without it (`hall: false`): a cue's length budget is its own sound.
- **Voice limit:** 24 cues at once. A 25th cuts the oldest (fast fade), so the newest hit always sounds. Low-priority cues (footsteps) are cut first and never cut another voice.
- **Unlock:** the context is created and resumed on the first gesture the browser counts as one (autoplay rules). The engine listens for `pointerdown`, `pointerup`, `touchend`, `click` and `keydown`, because a finger going down is not a user activation and lifting it is (#413). It tries on each one until the context reports `running`, then stops listening. If the browser stops the context later (iOS reports `interrupted`), it listens again. Before the unlock, and without WebAudio, `fx:sound` still counts but plays nothing.
- **Hidden page (#413):** on `visibilitychange` to hidden the master fades out (`Mixer.hush`, about 40 ms) and the context is then suspended; showing the page resumes it and fades back in. A context no gesture ever started is left alone. The context clock stops while suspended, and the music, the cues' tails and the voice pool all run on that clock, so they carry on from where they were with nothing to catch up on. Notes the string bank's worker finishes meanwhile just land in the bank. The game pauses on hide too, but that is settings/ (#422): it opens the pause menu, so the page comes back to the menu with the music at its paused level. Its `game:paused` reaches audio/ just before the fade, so `ui-open` starts then and, like any cue's tail, carries on when the page shows.
- **Ducking:** nested cinematics hold the duck until the last one ends.

## Music

The music's code loads on the first gesture (`music-loader.ts`), so it stays out of the first-load chunk. A load that fails while the game runs warns, sends `audio:music-failed` and tries again on the next `room:entered`, up to 3 loads in all. Code that loads but whose player throws as it is built is final at once, as it would fail the same way again; telemetry/ records each failure. One that settles after dispose is dropped (#473, #485).
[`music/`](music/) plays a slow lullaby waltz on fingerpicked guitars (#262; 3/4, 72 BPM, a 16-bar loop of 40 s) written as note data in [`score.ts`](music/score.ts). It opens on the heirloom motif, quotes it again in bar 15, and plays in the generation's key (`chimeKey`, read once per loop), so the chime sits inside the music. On odd loops the tune rests for the first half, so it breathes over a 15-minute run. It plays about half as many notes a second as the marimba waltz before it (about 3 a second in the village, against 5), so each one has room to ring.

Six code-built stems (and, from #474, five recorded ones) run on one `Sequencer` clock, each with its own gain, and the mix goes through a fixed +6 dB lift (`MUSIC_TRIM`, #219) on its way to the music bus:

| Stem | Sound |
|---|---|
| `pad` | volume swells on a steel string under the bar's chord (root and fifth): the pluck faded in so only the ring is left |
| `melody` | the tune on a nylon-string guitar, an octave under the chime |
| `waltz` | the village's fingerpicking: the thumb on the root, a two-note pinch on two, every other bar one more on three |
| `explore` | a slow twelve-string arpeggio, one note a beat, and a high mbira tine every fourth bar |
| `river` | the river's figure (#283): the thumb low on the root, then a ripple falling down the chord on the twelve-string, like water over stones |
| `combat` | frame drum, tom, shaker on the off-beats and a palm-muted low string, in three bar patterns with a fill closing each four-bar phrase (a marimba run at bars 8 and 16) |

The guitars are modelled, not sampled ([`strings.ts`](strings.ts)): Karplus-Strong strings with a fractional-delay tuning allpass; an excitation shaped by the pluck point and softened by the finger (a quieter note is darker); a second polarisation a cent or two off that dies faster; a twelve-string's octave course; open strings that ring in sympathy when their harmonics line up with the note; and the body's air and top-plate resonances. The voices (`NYLON`, `TWELVE`, `SWELL`, `MUTED`) are plain numbers. Each note renders once to a mono buffer at 24 kHz ([`string-bank.ts`](string-bank.ts), about 0.3 MB a note, the 96 most recent kept) and plays as one buffer source through `Synth.pluck`, which adds the velocity's tone, a volume swell or a hand damping the string. The music asks the bank to render a key's 55 notes ahead in a worker ([`strings.worker.ts`](strings.worker.ts), about 0.4 s of worker time) when it reads the key; anything not ready renders on the spot (a few ms a note). The cues played on strings (`strings: true`) are warmed the same way when the context starts and at each new run.

The marimba and mbira are still modal (D48, #255) and now support the guitars: the fight's runs and stabs, and the forest's high answers. The guitars go through a slow chorus and a dotted-eighth echo bouncing left and right (`CHORUS_WET`, `ECHO_WET`), then the whole mix into the shared hall. Notes land up to 12 ms late and vary a little in touch, as a player would. Each stem has a fixed place left to right.

Game state only moves stem gains, so stems never drift: a stem that fades in rejoins on the shared beat, and a stem at zero isn't scheduled at all. [`director.ts`](music/director.ts) reads the state from events, and [`mix.ts`](music/mix.ts) maps it to levels:

| State | pad | melody | waltz | explore | river | combat |
|---|---|---|---|---|---|---|
| village (and castle) | 0.8 | 1 | 0.9 | 0 | 0 | 0 |
| forest | 0.8 | 0.35 | 0 | 1 | 0 | 0 |
| river | 0.8 | 0.25 | 0 | 0 | 1 | 0 |
| enemies alive | 0.8 | x0.6 | 0.5 (village) | as area | as area | 1 |
| guardian fight | 1 | 0 | 0 | 0.6 (not the river) | 0.6 (the river) | 1 |
| guardian fight, recorded (#474) | 0 | 0 | 0 | 0 | 0 | 1 (drums only) |
| fallen, until the next run | 0.6 | 0 | 0 | 0 | 0 | 0 |

- Area comes from `room:entered` (`RoomDef.area`); enemies from `enemy:spawned` / `enemy:died`, cleared on `room:exited`; the guardian fight from `guardian:encountered` (not when friendly) until `guardian:yielded` or `guardian:resolved`; mourning from `player:died` until `run:started`. Cinematics duck the whole music bus (see Mixer).
- Drums come in with a 0.15 s time constant (well inside a second); other stems rise over about 1.5 s and leave over about 2.5 s.
- A fight starting (#256) comes in on an accent on the next eighth (frame drum and a marimba chord at full strength), then a bar or so of toms and marimba climbing the chord into the next downbeat, where the loop picks up. When the last enemy in a room dies (the director passes `cleared`), the loop stops where it's been scheduled to, a soft tom roll swells over the half second to the `room-clear` cue, and the drums fade from there (`CLEAR_HANDOVER`). Leaving mid-fight just fades them.
- The music starts with the context on the first gesture (see Unlock). `frame()` schedules 0.3 s ahead; with the music bus at zero nothing is scheduled. A hidden page suspends the context, so the music's clock stops with it. If frames stop while the context keeps running (a long stall), the clock skips ahead to the next beat instead of playing the backlog.
- **The river's bed (#283):** in the river's rooms a bed of moving water plays under the music ([`ambience.ts`](music/ambience.ts)): a low rush of looped noise whose colour drifts over about ten seconds, a brighter babble wandering in pitch and swelling, and bubbles (a sine rising as it dies, [`water.ts`](water.ts)) popping either side, about four a second in clumps. It's on the effects bus, not the music's, so the music slider leaves the river running; it drops to 0.6 under a fight, goes with mourning, and stops its sources four seconds after the heir leaves. The music owns it (`Music.river`) so it follows the same state.
- **The river on recorded instruments (#474, D49):** once the music's instruments have loaded, the river at peace plays the guitar and klezmer blend Adam picked in #434, alone: two stems, `riverBed` (a fingerpicked guitar in a lilting figure, three notes a beat, two bars a chord: I, bII, vii, I, I, bII, iv, I in freygish on the key's tonic) and `riverGuest` (the clarinet sings bars 3 to 8 and 13 to 15, the violin answers in 9 to 12, with scoops, vibrato and the klezmer sob). The guest plays every other loop, with the guitar alone in between. Both follow the generation's key. An ordinary fight at the river, mourning, and every other area at peace keep the code-built mix (`layerGains(state, recorded)`). The notes are University of Iowa recordings, a note every three semitones or so (13 guitar, 8 clarinet, 7 violin; mono 80 kbps, 0.8 MB), played at any note by playback rate with the expression as curves on that rate ([`music/sampled.ts`](music/sampled.ts)). They're fetched the first time the music leaves the village (`SampleBank.loadMusic`), so a player who never leaves the village never downloads them, and the switch happens when the last one decodes; until then the code-built river plays. A file that fails is tried again on a room change, like the effects, and the switch follows if it loads. `RECORDED_GAIN` puts the blend, guest included, within 0.2 dB (RMS) of the code-built river it replaces. A render with the recorded notes off passes `recorded: false` to `Music`, so they're never fetched mid-render and the "before" really is the code-built river. `node src/systems/audio/tools/render-river.mjs <out-dir>` renders the before and after.
- **The guardians on recorded instruments (#474, D49):** once the same notes have loaded, a guardian's fight plays `guardianBed`, the guitar driving in eighths in the river's mode (freygish, a chord a bar, a run down the scale closing bars 8 and 16), under a klezmer guest: the violin for the Old Stag (`stagGuest`), the low clarinet for the troll (`trollGuest`, picked by the river's area). The guest plays four bars, then rests four, so it is heard within ten seconds of any fight's start and still only half the time. The fight layer keeps its drums at the same level and drops its pitched notes (`Music.drumsOnly`), which are in the village's mode, through the fade after the fight too; the lift into the fight is on the guitar. Until the notes load, and if they load mid-fight, it is the code-built mix that plays first.
- **The death sting (#474, D49):** `fallen` is a cue, not a stem, but plays the same instruments (`band: true`, so offline renders load them for it). It needs every note loaded, or it plays the code-built sting. The guardian's guest lets go within a second of the death, so the sting has its clarinet to itself. `node src/systems/audio/tools/render-guests.mjs <out-dir> --label after` renders the guests' listening pack; `--root <checkout>` renders the same timelines from another checkout for the before.
- Cost: scheduling takes about 0.05 ms of main-thread time per frame (`__game.music.updateMs`); the guitar notes render in a worker and play as buffers on the audio thread. Offline, 36 s of forest music renders in about 1.6 s on an M-series Mac, notes included (2.2 s before #262), and the hall's convolver replaces #255's room.

## Adding to it (wave 2)

- **New cue:** add a `CueDef` to the right file in `cues/` with its bus, jitter, `maxLength` and a `play(synth, t, pitch, gain)` built from the `Synth` helpers (`tone`, `swell`, `noiseBurst`, `ticks`, `tine`, `pluck`, `tremolo`, `lowpass`), or from raw nodes on `synth.ac` connected to `synth.out` with sources handed to `synth.schedule`. Use `ladder` for rising runs, `minGap` for moments that can fire twice, `keyed` to follow the generation's key, `variants` for other takes of a sound that repeats a lot, `priority: 'low'` for a sound that must sit under all the others, `wet` to ring further into the hall, and set `strings: true` on any cue that calls `pluck`, so its notes are rendered ahead (a unit test checks the flag). Add a row to the table above. The e2e check renders every cue, and every take of it, at full volume and fails if one clips or outruns its `maxLength`.
- **More music:** new stems go in `score.ts` (`STEMS`, `SCORE`), their voice in `music/index.ts` (`play`, and `STEM_VOICE` for the guitar its notes warm on) or `music/instruments.ts`, their levels in `mix.ts`. A new area or state goes in `MusicState` and `director.ts`.
- **Hearing it:** `__game.do('playCue', 'crunch')` in the console plays any cue after one key press. `node src/systems/audio/tools/render-wav.mjs <out-dir> [--before <ref>]` renders the M1 moments, the whole catalogue and the chime in four keys (with `--before`, also the moments through an older ref's juice sounds); `--music` renders a short music tour. `node src/systems/audio/tools/render-pack.mjs <out-dir> [--only 01,08] [--prefix after-]` renders the listening pack (#219): every music state, a run tour, cues over the music through the real mixer, the catalogue with each cue's peak, the chime, and a fight from first spawn to `room-clear` (13). Samples are saved as MP3 when ffmpeg is installed. `node src/systems/audio/tools/render-cues.mjs <out-dir> [--cues hit,crunch] [--compare thud]` renders the named cues one by one as WAVs, every take of each, with an `index.txt` of each one's length, peak, RMS and spectral centroid (#258); without `--cues`, the #258 set and all of it in play over the village music. `node src/systems/audio/tools/render-ab.mjs <out-dir> --prefix after-` renders the short A/B pack (#262) as WAVs: a village phrase, a forest phrase, a forest fight to `room-clear` and the moment cues; it only uses `render.ts`, so it also renders older refs.

## Debug

`__game.audio`: `{ state, counts: {crunch, ...}, sounded, voices, maxVoices, stolen, unknown: [], buses: {master, music, sfx, ui, ducked}, strings: {notes, ahead, inline, pending, worker} }` (`strings`: guitar notes held, rendered ahead by the worker, rendered inline because they weren't ready, and still with the worker). `__game.music`: `{ state, gains (targets), levels (now), beat, loop, key, notes, skipped, updateMs, river: {level, running, bubbles} }`. `counts` rises per request; `sounded` only when the cue reached the speakers. `__game.do('playCue', id)` plays a cue; `__game.do('measureCues')` (dev and Playwright builds) renders every cue offline and returns its peak and length.

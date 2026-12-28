# camera/ - owner #2

Fixed three-quarter overhead camera that follows the heir and frames each room; cutaway walls so the heir is never hidden; cinematic push-ins on request.

| | |
|---|---|
| Emits | `cinematic:started`, `cinematic:skipped`, `cinematic:ended` |
| Consumes | `room:entered` (snap and reframe), `cinematic:request`, `kingdom:reset` |
| Writes | `ctx.camera` transform and fov (sole writer); swaps materials on meshes it cuts away (restored afterwards) |
| Reads | `ctx.entities.player`, `ctx.camera.userData.shake`, room sizes from `world/rooms` |

Notes
- Runs in `frame()` (per render frame, real time) so it stays smooth through hit-stop.
- Pitch 52 degrees, 16.5 m from the focus, fov 40 (`framing.ts`). Leads slightly along the heir's velocity, further at full stride (`lead.ts`, #640), and clamps so the view stays inside the room plus a 1 m margin; a room smaller than the view is centred.
- The stride's extra lead outlasts the stride, so the picture never goes back when a dash, a wall or a stop ends it. It waits for the heir to come up to it. If something wakes, or they turn, it goes back gently (`GOES`).
- Screen shake belongs to juice/: it writes a `{x, y, z}` offset to `ctx.camera.userData.shake` in its `frame()`, which runs before camera's. Camera adds that offset after following. Nobody else moves the camera.

## Aside for an ambush (#842, [`lean.ts`](lean.ts))

By a room's edge the picture stops short of centring the heir, and on a phone the only floor left for a wave can be under the hearts or off the screen. While `ctx.entities.watch` names spots (surprises/ writes it), `leanFor` looks for the least move, 6 m at most, that has the heir and all of them clear of the HUD.

- The heir comes first, then as many of the others as fit. Who is behind a line at the foot of the screen only decides between equals.
- At most 4 m a second, with a soft start and stop, and it stands still while any enemy winds up a blow.
- Under reduced motion it only moves for somebody who would land unseen, not for the eyes before that.

## Cutaway

Every frame, rays from the camera to the heir's waist and head find meshes in the way, and rays to the shins and both sides find scenery in the way (`sight.ts`, #631). Scenery up to 1.3 m, like a chest or a crate, stays solid for those, and enemies too, as they stand beside the heir all the time. Faded scenery stays so until it is clear of two more points 0.5 m to either side, so it never blinks at an edge. Shots and falls use the first two alone. Each one's material is swapped for a camera-owned translucent copy (one copy per original material) and swapped back 0.3 s after it stops occluding (a figure's after 0.2 s). Shared world materials are never mutated.

- `blocks.ts` answers whether a mesh is on a line as three's raycast does, but skips most of a large mesh's triangles: boxes round every 32 of them rule out the rest. Tested whole, the family's house took half of a frame's time on the processor (#740).
- On a room's first frames every copy it could need is drawn once at no size, so the first wall to fade builds no shader (#604).
- Ignored: invisible meshes, already-transparent materials, meshes with a bounding radius under 0.75 m (pots, debris, coins), and the heir.
- **Figures.** A figure, with `userData.figure = true` on its root (guardian/'s), never fades, in a fight or on its knees: it used to go see-through and back as the two circled, and seemed to blink (#819). While one is near enough to the line from the camera to hide some of the heir, camera/ sets `PlayerHandle.behindFigure` and player/ shows the heir's outline through it.
- A cut copy follows its original's emissive, so a tell or a hit flash still shows.
- **A kneeling guardian** (`guardian:yielded` until `guardian:resolved`) is kept in sight like the heir: scenery in front of it nearly vanishes (6%). It stays solid itself.
- `userData.cutawayWithParent = true` on a mesh that stands on another (the stork's nest) fades it with the one below, or by itself when only it is in the way.
- **Opt out** with `mesh.userData.noCutaway = true` (e.g. a floor, a ceiling you want solid).
- If you swap a mesh's material yourself while it's cut, camera restores the original it saw. Avoid that, or set `noCutaway`.
- Debug: `__game.camera` gives `position`, `focus`, `cutaway` (count) and `cut` (mesh names).

## A room's own framing (#835)

`entities.outlook` frames a whole room its own way for ordinary play, from the first frame in it: the river seal's is low and wide, for the castle. It gives way to `entities.view` and to any shot. The heir stays clear of the controls, and unlike in a `view` the door arrows stay.

## The heir's death (#637)

Over the first second of `ctx.time.fall` the camera comes in from wherever it is to 6 m from the body, which player/ has dropped clear of walls and foes (`fall-way.ts`). It looks a little below them, so hud/'s words fit under. It runs on real time, not steps: at a quarter speed a step comes only every fourth frame. With `prefers-reduced-motion` it stays put. It wins over the duel framing and over any shot, which ends as the heir dies.

## The duel framing (#635, [`duel.ts`](duel.ts))

From `guardian:encountered` (unless it is friendly) until `guardian:resolved` or the room is left, the follow pose holds the heir and the whole guardian: it moves off the heir, and pulls out to 1.45 times the usual distance at most, by just enough. From 13 m apart that fades, and from 19 m on it follows the heir alone (`DUEL_RANGE`, `DUEL_FADE`), so no step swings the picture. Where even the widest picture can't hold both, it holds on for 1.5 m with only the tips of the guardian cut off, and is back on the heir 5 m after that.

The heir comes first (#651): all through a fight they stay in the part of the screen the HUD leaves free. `clear.ts` measures that four times a second from the real boxes of the guardian's bar, the control hints and the touch buttons, and eases into a change. The sides close in only for an heir as low on the screen as the thumbs' places or as high as the menu buttons, so on a tablet there is still room for the guardian. Lines spoken in the fight don't count; but on the smallest phone a place line sends the control hints away, and the picture eases into the room they leave. `holdHeir()` also corrects the pose as drawn, since following and pulling out both lag: it holds the heir where they are drawn (`heir-rig`), not where the last step left them, or the picture would shake on any screen that isn't at 60 Hz. The mark for a guardian out of the picture is world/'s (`foe-pin`). `__game.camera.distance` is the live distance.

## The kneeling guardian (#750, [`kneel.ts`](kneel.ts))

From `guardian:yielded` until `guardian:resolved` the picture holds the whole guardian and the heir in the part of the screen the HUD leaves free. The heir keeps control throughout.

- Five times a second `clearLook` tries a grid of pictures up to 9 m aside and as wide as a duel's, against the real boxes of the HUD, and takes the one that hides the least of the two. Among equals it prefers a near one with the guardian about the middle. It changes only for a clearly better one, so it doesn't wander.
- Above the guardian it keeps room for the exit arrows, or for the plea over its head (`ARROWS`, `PLEA`).
- The heir comes first here too: `holdHeir()` has the last word as in the fight, and `clearLook` judges each picture as that will leave it.
- The guardian's pull on the picture is whole within 5 m of the heir and gone at 8 m, with no step (`pullAt`). An heir who walks off to spare it is followed as in the fight.

## Cinematics

Any system may emit `cinematic:request { id, focus, distance, pushMs, holdMs }`. camera/ emits `cinematic:started { id }`, eases from the game framing to `focus` at `distance` and a 20 degree pitch, or its own `pitchDeg` (`cinematic.ts`), over `pushMs`, holds for `holdMs`, eases back over `pushMs`, then emits `cinematic:ended { id }`. player/ ignores input in between.

`sight` names more points that scenery in front of fades for, as it does for the heir.

With a `path` (keys of `atMs`, `focus`, `distance`, `pitchDeg` and `yawDeg`) it cuts to the first key instead and flies along them for `pushMs + holdMs`, then returns as above; `pushMs: 0` cuts back. Two keys at one time are a cut. The heir is not drawn while the camera passes within 5 m of them (2.2 m in `guardian-fall`, where they belong in the picture; there a cut stays cut until the shot ends, and nothing nearer the lens than the ground at the foot of the picture is drawn: `lensClear`). A skip emits `cinematic:skipped { id }` and returns from wherever the camera is; leaving the room ends any shot at once.

```mermaid
flowchart LR
    R[cinematic:request] --> S[started] --> P[push in<br/>pushMs] --> H[hold<br/>holdMs] --> B[back to the live<br/>follow pose, pushMs] --> E[ended]
```

- The follow camera keeps tracking underneath, and the return blends to its live pose, landing on it exactly, so following resumes with no jump (unit-tested).
- Timed in simulation steps (`update`), not render frames: a paused or stepped game holds the shot, and `ended` always comes.
- **Skip.** A request with `skipAfterMs` is skippable from then until its return starts: attack, interact or dash (not pause, which opens the menu) jumps to the start of the return, which still eases back and emits `ended` as usual. Without the field it can't be skipped. The chest opening uses 2000; the seal break (#71) uses the same field.
- A second request cuts the first short: `ended` for the old id, then the new push starts from wherever the camera is.
- Debug: `__game.cinematic` (running id or null).

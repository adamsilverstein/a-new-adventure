# touch/ - #424, #425

The on-screen controls for a phone or tablet in landscape: a stick that floats under the left thumb, Attack, Dash, Cast and Use under the right, and Pause and Map in the top left corner (#425, #450). A tap on the field passes a card or skips a cinematic. Everything goes in through `ctx.input.touch` (#423), so player/ and combat/ read it as they read a gamepad: aim follows the stick, or the facing when the stick is still. Pure maths in [`model.ts`](model.ts), strings in [`strings.ts`](strings.ts).

| | |
|---|---|
| Emits | nothing |
| Consumes | `input:device`, `game:paused`, `game:resumed`, `generation:started`, `intro:finished`, `run:continue`, `cinematic:started`, `cinematic:ended`, `kingdom:reset`, `magic:changed`, `spell:cast` |
| Writes | its own child of `ctx.overlay` (`#touch-controls`), `ctx.input.touch` (`move`, `press`, `release`, `tap`; `tap` for `pause`, `map` and the field tap's `interact`) |
| Reads | `ctx.options.skipIntro`, `ctx.input.device`, `ctx.entities.player` (`controllable`, `position`), `ctx.entities.interactables`, `ctx.time.elapsed` (the cooldown) |

## When they show

Only while `ctx.input.device` is `touch` and the heir is in play. On a phone or a tablet with no mouse that is from the first frame: core boots as `touch` where a finger is the only pointer (#426), so the buttons are there for a thumb and for a screen reader before anything is touched. On a laptop with a touch screen it is from the first touch. So they are hidden:

- on keyboard, mouse and gamepad, where nothing else changes either
- while the pause menu or the newer-save notice is up (`game:paused`)
- while a generation card is up (`generation:started` to `intro:finished`; never with `?skipIntro=1`, which has no card)
- behind the death veil and the Continue prompt (the heir is not `controllable`)
- while a cinematic plays

The root stays mounted and is hidden with the `hidden` attribute. When the controls go, or any key, click or pad press takes the device, the stick and every held button are let go, so nothing a thumb held stays held behind a menu. The same happens when the window loses focus or the page hides: core releases everything touch holds then, and the controls have to forget their fingers with it.

This system sits just before hud/ in `src/systems/index.ts` for draw order only. It puts the controls under the HUD in the overlay: a speech bubble or a prompt is drawn over a button, never under it, and since the HUD takes no pointer events the button still gets the thumb. No event depends on the position: the card is known from `ctx.options.skipIntro`, as core's `setpiece.ts` knows it, not from hearing `generation:started` before hud/ answers it.

## The stick

```mermaid
flowchart LR
    down["pointerdown (touch)<br>left half, on the field"] --> base["base = where it landed"]
    base --> move["pointermove: (thumb - base) / reach"]
    move --> dz{"length > 0.2?"}
    dz -- no --> zero["move(0, 0)"]
    dz -- yes --> axis["move(x, y), length capped at 1"]
    move --> up["pointerup / pointercancel"] --> zero
```

- It has no element to land on. A `pointerdown` from a finger in the left half of the window, not on something in the overlay that takes pointer events, starts it there. So the very first touch of a session can steer, on a machine that booted as the keyboard and has yet to make `touch` the device.
- Reach is 13% of the screen's short side, held between 40 and 64 px (`stickRadius`).
- The axis is the pad stick's: nothing inside `STICK_DEADZONE` (0.2), the raw tilt past it, length 1 at the rim and beyond (`stickVector`). Screen-up is negative y.
- Until the first move, a faint resting stick (`.touch-rest`, a dashed ring and a knob) stands in the lower left (#572), since nothing else says a stick is there. It is a picture: the stick still starts wherever the thumb lands. It gives way to a thumb, comes back if that lifted without steering, and is gone for the rest of the page load once a thumb has steered.
- One finger owns it until it lifts. A second finger in the left half does nothing.
- It listens on the window, so it hears its finger lift wherever that happens.

## The buttons

| Button | Action | Shows |
|---|---|---|
| Attack (sword) | `attack` | always |
| Dash (wing) | `dash` | always |
| Use (hand) | `interact` | with an enabled interactable in reach, the test player/ makes (`inReach`) |
| Cast (the spell's glyph) | `cast` | once `magic:changed` carries a spell |

- Each is a `<button>` with a glyph and no words, named for screen readers through `t()`: Attack, Dash, Use, Cast. The glyphs come from `@art/glyphs`, where hud/ and settings/ get the same ones for their touch hints (#426).
- A press is `touch.press(action, pointerId)` on `pointerdown` (a mouse's left button only), and a release on that pointer's `pointerup`, `pointercancel` or `lostpointercapture`, whichever comes first (`Holds` releases a finger once). Each button does this itself, since a mouse or pen has no last-finger release in core. The pointer is captured, so a thumb or a mouse that slides off still lets go.
- A click with no pointer event just before it (a screen reader's activation) is `touch.tap(action)`.
- Two fingers on one button hold it until both lift. Stick and buttons do not share fingers, so walking while swinging and Dash then Attack work with two or three fingers down.
- Cast shows its cooldown as hud/'s spell glyph does: the ring refills over `cooldownMs` of game time and the glyph is smaller and dimmer while it runs (`data-state="cooling"`, `aria-disabled`). A new generation starts it ready. While the button is up, a rule in [`touch.css`](touch.css) hides hud/'s `.hud-spell`, which has the same corner.
- A hidden button leaves its place empty. Use coming and going does not move the others.

## Pause and Map (#425)

| Button | Action | What settings/ does with it |
|---|---|---|
| Pause (two bars) | `pause` | Opens the menu on Settings with Resume focused, as Esc does |
| Map (a folded map) | `map` | Opens the menu on Map, on the heir's room, as M does |

- They show and hide with the rest: only on touch, only in play. So they are gone while the menu, a card or a cinematic is up, and behind the death veil and the Continue prompt.
- Each sends `touch.tap(action)` on its `click`, when the finger has lifted. Nothing is held, so there is nothing to release. Acting on the press would open the menu under a finger still on the glass, and that finger's lift would be a click on whatever the menu put there.
- A click needs no pointer, so a screen reader's activation works. A right or middle button makes no click.
- A finger on one starts no stick: the stick ignores anything in the overlay that takes a finger.
- They are in the top left corner, `clamp(44px, 12vmin, 56px)` square. While touch is the device, shown or not, hud/'s hearts and coins move down under them (a rule in `touch.css`, keyed on `data-device` on this system's root, so they never jump under a card). Before #450 they sat 8em down the left edge, under the hearts: at 200% text on a phone that put them where the stick's thumb lands. The rest of the top band has no room: the guardian's bar fills the middle, and the generation and the minimap the right.
- Closing the menu is settings/'s: Resume acts on the tap's click, no game button is held by it, and play resumes with the finger already up. The tap reaches nothing in play.

## A tap to pass a card or skip a cinematic (#425)

While a card or a cinematic has the screen and the menu is not over it (`tapPasses`), a finger that lands on the field and lifts again sends `touch.tap('interact')`. That is the press hud/ and camera/ already wait for, so their rules hold with no change there:

- hud/ passes the generation card on an Interact press, but not in the card's first 0.5 s.
- camera/ skips a cinematic on it once the request's `skipAfterMs` has passed, and never one without that field.
- A finger already down when the card came up (a thumb still on the field from the fight, #207) never landed on the card, so its lift sends nothing (`FieldTaps`). A cancelled touch sends nothing either.
- Not behind the Continue prompt: its button is a real one and takes the tap itself.
- The controls are hidden through all of this, and the press is Interact, so the tap is never a swing or a dash. Under a kingdom's first card the heir is already live, and the press is an Interact press there too, as E is.

## Layout

Bottom right: Attack in the corner (1.35 of a button), Dash beside it (1.1), Cast above Attack and Use on the diagonal. A button is `clamp(44px, 15vmin, 76px)`: 56 px at 667x375, 76 px on a tablet. Sizes come from the screen, not the text scale: the buttons carry no words, and a thumb is no bigger at 200% text.

The stick is left of the middle and the buttons right of it at every landscape size tested (568x320, 667x375, 844x390, 1180x820), where no button crosses the hearts, the pouch and bank, the generation, the minimap, the interact prompt or the speaker.

**Safe areas (#429).** The root is inset by the `--safe-*` variables (`index.html`, from `env(safe-area-inset-*)`), so every control keeps off an iPhone's notch and home indicator. The stick is drawn at the finger's `clientX`/`clientY`, so it is placed from the screen's corner, not the inset root's. While touch is the device, hud/'s toast column ends where the buttons begin (`2.95` buttons in from the right), so the first-run panel and an item's toast never run under Dash. On a short screen it also draws hud/'s notes at 85% of the text size and stops the hearts, coins and generation at 20 px, and on the shortest the notes too (#472); see hud/'s README.

Not handled here: Portrait is settings/'s turn card (#428), which pauses the game, so the controls hide and let go as they do for the menu. The touch hints in place of key caps (#426) are hud/'s and settings/'s.

## Accessibility

- A held button fills in and shrinks; a cooling spell has its ring and a smaller glyph. Neither reads by hue alone. Colour-safe mode swaps the ring's gold.
- `prefers-reduced-motion` drops the transitions.
- The stick is `aria-hidden`: it has nothing a screen reader can work.

Debug: `__game.touch` (`shown`, `stick: { down, base, axis }`, `rest` (the resting stick is up), `held`, `menu` (the Pause and Map buttons showing), `use`, `cast: { shown, left }`).

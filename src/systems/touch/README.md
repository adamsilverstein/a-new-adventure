# touch/ - #424

The on-screen controls for a phone or tablet in landscape: a stick that floats under the left thumb, and Attack, Dash, Cast and Use under the right. Everything goes in through `ctx.input.touch` (#423), so player/ and combat/ read it as they read a gamepad: aim follows the stick, or the facing when the stick is still. Pure maths in [`model.ts`](model.ts), strings in [`strings.ts`](strings.ts).

| | |
|---|---|
| Emits | nothing |
| Consumes | `input:device`, `game:paused`, `game:resumed`, `generation:started`, `intro:finished`, `run:continue`, `cinematic:started`, `cinematic:ended`, `kingdom:reset`, `magic:changed`, `spell:cast` |
| Writes | its own child of `ctx.overlay` (`#touch-controls`), `ctx.input.touch` (`move`, `press`, `release`, `tap`) |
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

## Layout

Bottom right: Attack in the corner (1.35 of a button), Dash beside it (1.1), Cast above Attack and Use on the diagonal. A button is `clamp(44px, 15vmin, 76px)`: 56 px at 667x375, 76 px on a tablet. Sizes come from the screen, not the text scale: the buttons carry no words, and a thumb is no bigger at 200% text.

The stick is left of the middle and the buttons right of it at every landscape size tested (667x375, 844x390, 1180x820), where no button crosses the hearts, the pouch and bank, the generation, the minimap, the interact prompt or the speaker.

Not handled here: safe areas and the toast column, whose first-run panel can run under the Dash button on a phone (#429); the pause and map buttons (#425). Portrait is settings/'s turn card (#428), which pauses the game, so the controls hide and let go as they do for the menu. The touch hints in place of key caps (#426) are hud/'s and settings/'s.

## Accessibility

- A held button fills in and shrinks; a cooling spell has its ring and a smaller glyph. Neither reads by hue alone. Colour-safe mode swaps the ring's gold.
- `prefers-reduced-motion` drops the transitions.
- The stick is `aria-hidden`: it has nothing a screen reader can work.

Debug: `__game.touch` (`shown`, `stick: { down, base, axis }`, `held`, `use`, `cast: { shown, left }`).

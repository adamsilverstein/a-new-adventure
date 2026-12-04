# A New Adventure

An action roguelite where every death passes the sword to your heir, and the kingdom remembers everything your family did.

M1 prototype. Design docs live in [planning/game-design](planning/game-design/); the code layout, ownership and conventions are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```sh
nvm use && npm ci
npm run dev    # http://localhost:5173/?skipIntro=1
npm run typecheck && npm run lint && npm test && npm run e2e
```

The e2e suite runs in two Playwright projects: `chromium` (desktop) for most specs, and `phone` (844x390, touch, `isMobile`) for the touch-only play-through in `e2e/phone/`. Run the phone one alone with `npx playwright test --project=phone`.

## Controls

| Action | Keyboard and mouse | Gamepad (Xbox / PlayStation) |
|---|---|---|
| Move | WASD or arrow keys | Left stick or d-pad |
| Dash | Space, Shift, right click, L or X | A / Cross, or RT / R2 |
| Attack | Left click, J or Z | X / Square, or RB / R1 |
| Interact | E, K, C or Enter | Y / Triangle, or B / Circle |
| Cast | Q, V or middle click | LB / L1 |
| Map | M or Tab | View / Share |
| Pause and settings | Escape or P | Start / Options |
| Continue as the next heir | Any dash, attack or interact input | Any dash, attack or interact button |

Every binding can be changed in the pause menu. On a gamepad the menu uses the d-pad or left stick to move, left and right to change sliders, A to select and B or Start to close. Playtest builds export telemetry with F8 (Shift+F8 copies it).

The game itself teaches these without words, so keep this table out of the game. The itch.io page text is in [docs/ITCH-PAGE.md](docs/ITCH-PAGE.md).

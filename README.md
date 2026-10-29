# A New Adventure

An action roguelite where every death passes the sword to your heir, and the kingdom remembers everything your family did.

M1 prototype. Design docs live in [planning/game-design](planning/game-design/); the code layout, ownership and conventions are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```sh
nvm use && npm ci
npm run dev    # http://localhost:5173/?skipIntro=1
npm run typecheck && npm run lint && npm test && npm run e2e
```

Controls: WASD or left stick to move, Space / A to dash, J or left click / X to attack, E / Y to interact.

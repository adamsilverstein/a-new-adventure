# camera/ - owner #2

Fixed three-quarter overhead camera that follows the heir and frames each room; cutaway walls so the heir is never hidden.

| | |
|---|---|
| Emits | none |
| Consumes | `room:entered` (reframe) |
| Writes | `ctx.camera` transform (sole writer) |
| Reads | `ctx.entities.player`, `ctx.camera.userData.shake` |

Notes
- Runs in `frame()` (per render frame, real time) so it stays smooth through hit-stop.
- Screen shake belongs to juice/: it writes a `{x, y, z}` offset to `ctx.camera.userData.shake` in its `frame()`, which runs before camera's. Camera adds that offset after following. Nobody else moves the camera.

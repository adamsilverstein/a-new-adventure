# Art-pipeline spike - owner #10

One medium-poly heir at three ages (young, adult, old) on one shared rig, with walk, dash and attack retargeted. Judged at the prototype's camera distance. See `planning/game-design/13-prototype-brief.md`.

**Findings: [REPORT.md](REPORT.md).**

| Path | What |
|---|---|
| `src/variants.ts` | Age parameters and the constant family markers |
| `src/rig.ts` | The shared 19-bone rig |
| `src/heir.ts` | Builds a heir from parametric parts into one skinned mesh |
| `src/clips.ts` | Shared idle/walk/dash/attack clips and `retarget()` |
| `src/main.ts`, `index.html` | Viewer (`npm run art-spike`, port 5191) |
| `scripts/capture.mjs` | Exports `.glb` and takes screenshots (`npm run art-spike:capture`) |
| `sheet.html`, `src/sheet.ts` | Contact-sheet viewer for the game's heir in `src/art` (#51), under the game's lights and camera |
| `scripts/sheet.mjs` | `npm run art:capture`: young, adult and old at game distance and portrait, into `screenshots/sheet/contact-sheet.png` |
| `scripts/village.mjs` | `npm run art:village`: the real game's village at 1280x720 with the three heirs standing in it |
| `scripts/coplanar.mjs` | `npm run art:coplanar`: faces that share a plane in every room, and how many pixels each pair fights over, close up from the game camera's heading (#442). Run it after adding or changing a kit piece |
| `public/glb/` | Exported heirs, about 330 KiB each |
| `screenshots/` | Review screenshots |

It is outside `src/` and excluded from lint; nothing in the game imports it. The spike's own `src/` files are kept as the record of the experiment; the heir the game uses now lives in [`src/art/`](../src/art/README.md). Typecheck with `npx tsc --noEmit -p art-spike`.

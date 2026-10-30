# Deploying the prototype

`.github/workflows/deploy.yml` builds the release build and publishes it. Nothing
deploys until you switch a target on, so the workflow is safe to merge first.

```
push (any branch) ──> build: npm ci, npm run build ──> artifact "web-build" (14 days)
                                │
push to main ───────────────────┼──> itch     (if ITCH_TARGET variable and BUTLER_API_KEY secret)
                                └──> pages    (if PAGES_ENABLED variable is "true")
```

The release build is `npm run build`. It ignores the URL test flags (`?seed=`,
`?fresh=1`, `?kingdom=`, `?skipIntro=1`), which only work in `vite dev` and the
Playwright build (`npm run build:e2e`). Vite's `base: './'` keeps asset paths
relative, so the same `dist/` works on itch.io and on a Pages subpath.

The physics engine ships as a separate `assets/rapier_wasm3d_bg-*.wasm` (about
3 MB, 1.2 MB gzipped) rather than inside the JS. The host should serve it as
`application/wasm` so the browser compiles it while it downloads; itch.io and
GitHub Pages both do. A host that sends another type still works, just a little
slower to start (wasm-bindgen falls back to fetching the whole file first).

## Any branch: download a build

Every push to main uploads `dist/` as the `web-build` artifact. For another
branch, start one with `gh workflow run deploy.yml --ref <branch>`. Open the
run under **Actions > Deploy**, download `web-build`, unzip, and serve it:

```sh
npx vite preview --outDir path/to/web-build
```

(Opening `index.html` from disk doesn't work; the browser blocks module scripts
over `file://`.)

## itch.io (issue #17)

1. Create the project page on itch.io: **Kind of project: HTML**, then upload
   nothing (butler fills it). Note the target as `user/game`, for example
   `adamsilverstein/a-new-adventure`.
2. Create an API key at <https://itch.io/user/settings/api-keys>.
3. In the repo settings:
   - **Secrets and variables > Actions > Secrets**: `BUTLER_API_KEY` = the key.
   - **Secrets and variables > Actions > Variables**: `ITCH_TARGET` = `user/game`.
4. Push to main (or re-run **Deploy** with *Run workflow*). butler pushes to the
   `html5` channel with the short commit SHA as the version.
5. On the itch page, tick **This file will be played in the browser** for the
   `html5` upload, set the viewport (1280 x 720 works), and enable
   **Fullscreen button**. For playtesters, set visibility to *Restricted* and
   share the secret link.

Either one missing and the job does nothing.

## GitHub Pages (optional)

Pages on a private repository needs a paid GitHub plan. To use it:

1. **Settings > Pages > Source: GitHub Actions**.
2. **Secrets and variables > Actions > Variables**: `PAGES_ENABLED` = `true`.
3. Push to main. The `github-pages` environment shows the URL.

## Checking a deploy

Check it by hand: the browser's network panel shows the `.wasm` loading as
`application/wasm`, it boots into the village, a pot smashes, dying shows
"Continue as <heir>" within 10 s, and pressing it starts generation 2.

The release build still installs the `window.__game` debug hook (only the URL
flags are compiled out). That helps diagnose a playtester's build from the
console, but it can also cheat, for example `__game.do('nextGeneration')`, so
don't treat a telemetry export as tamper-proof.

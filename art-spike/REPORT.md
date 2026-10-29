# Art-pipeline spike report (#10)

**Question** (P9-03, risk #2, O5): can we make one medium-poly heir at three ages on one shared rig, with walk, dash and attack shared across all three, that reads as one family at the prototype's camera distance? And how many director minutes does curation take?

**Short answer:** the rig, retarget and export pipeline works and is cheap. At game distance the three read as **one household at three ages**, but the family read comes from **costume and palette** (cape, sash, sword), not from the face. Faces do not read at game distance. The chest clip (O5) needs a close-up.

## How to view

```sh
nvm use && npm ci
npm run art-spike            # viewer on http://localhost:5191 (animation, camera and source toggles)
npm run art-spike:capture    # re-export the .glb files and re-take every screenshot (port: ART_SPIKE_PORT)
npx tsc --noEmit -p art-spike
```

The viewer is a separate Vite root (`art-spike/vite.config.ts`). The game's build, lint and tests don't see it.

## Approach

No generators or downloaded models: the heir is built in code from parametric parts.

```mermaid
flowchart LR
    V[variants.ts<br/>age params + FAMILY constants] --> R[rig.ts<br/>19 named bones, rest pose per age]
    V --> H[heir.ts<br/>parts in bone space, skinned, merged]
    R --> H
    C[clips.ts<br/>idle, walk, dash, attack<br/>authored once as deltas] --> T[retarget: rest x delta,<br/>hips scaled by leg length]
    R --> T
    H --> E[GLTFExporter .glb]
    T --> E
    E --> L[GLTFLoader round-trip check]
```

1. **One rig** (`src/rig.ts`): 19 bones with the same names and hierarchy for every heir (`Root`, `Hips`, `Spine`, `Chest`, `Neck`, `Head`, `Cape`, arms, legs). Age changes only bone **lengths** and **rest rotations** (the old heir's hunch and bent knees are rest rotations).
2. **One heir builder** (`src/heir.ts`): about 70 primitive parts (lathes, capsules, spheres, cones) placed in bone space, skinned to one bone or blended between two (torso, cape, sash, elbows, knees), vertex-coloured, and merged into **one SkinnedMesh, one material, one draw call** per heir.
3. **Shared clips** (`src/clips.ts`): idle (looks around, touches the brooch), walk, dash and attack are written once as rotation deltas from rest. `retarget()` bakes each one onto a rig: `absolute = rest * delta`, hip motion scaled by hip height. That is why the old heir keeps his hunch while he walks and attacks.
4. **Export** to `.glb` with `GLTFExporter` (`public/glb/heir-*.glb`, 318-335 KiB each, 4 clips each). `scripts/capture.mjs` reloads them with `GLTFLoader` and fails if triangles, bones or clip names differ. They round-trip exactly.

### What says "family" and what says "age"

| Constant (family) | Varies (age) |
|---|---|
| Crimson cape with gold hem, crimson collar and sash, gold brooch | Height and proportions: young 1.55 m with a bigger head, adult 1.80 m and broad, old about 1.65 m and hunched |
| The family nose (long, bulbous) and heavy straight brow | Hair: auburn mop, auburn tied back, bald crown with a white ring |
| Skin tone, auburn hair (until it greys) | Beard: none, short auburn, long white |
| The heirloom sword | Posture: upright, upright, hunched with bent knees |
| | Tunic colour: green, blue, brown |

## Poly counts

| Variant | Triangles | Bones | Clips | .glb |
|---|---|---|---|---|
| Young | 5,636 | 19 | 4 | 326 KiB |
| Adult | 5,968 | 19 | 4 | 335 KiB |
| Old | 5,486 | 19 | 4 | 318 KiB |

About 5.5k triangles is a reasonable "medium-poly, not chunky" budget for a hero at this distance. Most of the file size is baked animation keys (30 fps, every frame); they could be keyed sparsely and quantised later.

## Does the family read hold at camera distance?

Camera: the game's offset `(0, 14, 11)`, FOV 40, looking at the feet. At that distance the heir is small (projected vertical size):

| Viewport | Young | Adult | Old | Head | Nose |
|---|---|---|---|---|---|
| 720p | 57 px tall | 67 px | 61 px | ~9 px | ~3-4 px |
| 1080p | 86 px | 101 px | 92 px | ~13 px | ~5 px |

**720p, 1:1 crop (the pixels a player gets), facing the camera, then facing away:**

![720p crop, front](screenshots/game-720-crop-walk.png) ![720p crop, back](screenshots/game-720-crop-back-walk.png)

**1080p, 1:1 crop:**

![1080p crop](screenshots/game-1080-crop-walk.png)

Full frames: [game-720-walk](screenshots/game-720-walk.png), [game-720-back-walk](screenshots/game-720-back-walk.png), [game-720-dash](screenshots/game-720-dash.png), [game-720-attack](screenshots/game-720-attack.png), [game-720-idle](screenshots/game-720-idle.png), [game-1080-walk](screenshots/game-1080-walk.png).

Honest verdict:

- **Family: yes, through costume.** From behind (half of all play) the cape fills the silhouette and all three look like the same house. From the front the crimson collar and sash, gold brooch and the same sword carry it, more weakly. Remove the cape and sash and the family read would be gone.
- **Face resemblance: no.** The family nose is 3-5 px and the brow 1-2 px. Nothing about the face survives at game distance, at either resolution.
- **Age: yes for old, weak for young vs adult.** The old heir reads instantly: a bald pink crown ringed in white, seen from above, plus the hunch. Young and adult are told apart mostly by **size**, which only works side by side. In play you see one heir at a time, so young vs adult rests on head-to-body ratio, a 2 px beard and the tunic colour. That is the weak spot.

Close up, everything reads as designed:

![Close-up walk](screenshots/close-walk.png)
![Close-up attack](screenshots/close-attack.png)
![Close-up dash](screenshots/close-dash.png)
![Close-up from behind](screenshots/close-back.png)
![Portrait](screenshots/portrait.png)

The `.glb` round trip renders identically: [glb-close-attack](screenshots/glb-close-attack.png), [glb-game-720-walk](screenshots/glb-game-720-walk.png).

### Shared animation across three bodies

Walk, dash and attack play on all three without per-variant authoring. Rotation deltas on a shared, axis-aligned rig handled very different proportions (a 1.55 m teen and a hunched 1.65 m old man) with no broken limbs and feet that stay on the floor. Visible flaws, all from the rigid-part construction rather than the retarget:

- At the extreme of the dash the thighs separate from the tunic skirt for a few frames.
- The old heir's arms are compensated for his hunch at rest; in the attack his sword arm sits a little higher than the others.
- The young heir's hair tufts read as small spikes close up.

None of these show at game distance.

## O5: does the five-second chest clip need a close-up?

**Yes.** The clip's beat is "grandfather, same face, older". At game distance a face is 9-13 px and the nose that carries the resemblance is 3-5 px. The clip needs a camera push-in to roughly the viewer's `portrait` framing (heads about 120 px tall at 720p), or a portrait insert for the flicker. The rig and meshes already hold up at that range, so it is a camera move in the clip, not new art. Recommend the clip's camera moves from game view to a close-up over about one second as the chest opens.

## Director curation minutes

What this spike measured is **agent-side** iteration, not the director's time: the director has not reviewed these yet. The heir took **two review rounds**. Round one (six screenshots) found five problems: the nose was too small to register, the old heir's brows and hair ring read as a bandage across his face, his long beard was hidden inside his neck, the family colour vanished from the front (fixed by adding the sash), and his cape stuck out stiffly because of the hunch. Round two was clean enough to stop.

Estimate for the director, based on that:

| Task | Minutes | Notes |
|---|---|---|
| First character (one family, three ages) | **15-20** | Two rounds of looking at a contact sheet (game crop + close-up) and writing notes, about 5 min each, plus a final yes |
| Each further heir in the same family | **3-5** | A parameter change (hair, beard, tunic); one look at the contact sheet |
| Per regional modular kit (est. 20-30 pieces) | **30-60** | Not tested here. Props are rigid (no rig, no animation) but more numerous; one contact sheet per kit, two rounds |

What keeps these numbers low is that `npm run art-spike:capture` produces the same contact sheet every time in about 6 seconds, so the director only looks at a fixed set of images and never opens a 3D tool.

## Scaling to AI-generated meshes later

The rig is the contract. A generator (or an artist) can replace `heir.ts` if each output:

1. Is a single skinned mesh bound to **the 19 bones by name** (`Root` ... `Foot.R`), in this hierarchy, Y up, facing +Z, metres, feet on Y = 0.
2. Has bones **axis-aligned with the model** in rest pose (no per-bone roll), so a delta about X means the same thing on every body. Most auto-riggers (Mixamo-style) add bone roll; we'd need a normalisation step that bakes roll out, or retarget in world space instead.
3. Has rest bone positions we can **read back** (bone lengths and hip height come from the file, not a parameter table).
4. Has at most 4 weights per vertex and sensible weights at hips and shoulders; generated meshes fail here most often.
5. Keeps family markers as **separate material slots or vertex-colour regions** (cape, sash, brooch), so we can force the exact family palette after generation instead of hoping the generator matches it.
6. Lands in a triangle budget (about 5-8k) and passes the same capture script, so curation stays a contact-sheet review.

Generation, cleanup and rigging are where the original risk (P9-03) lives, and this spike does not test them. It proves everything **after** a mesh exists: rig, shared clips, retarget, export, the in-browser runtime and the review loop.

## Recommendation for M2 (#32)

1. **Keep the procedural, parametric heir for M2.** It already meets "medium-poly, not chunky", costs 3-5 director minutes per new heir, and takes the AI-mesh risk out of the vertical slice. Treat AI-generated meshes as an upgrade to try against the rig contract above once the slice is fun, not a dependency.
2. **Lean on costume for the family read**, since faces don't survive the camera: keep cape, sash, brooch and sword as fixed family markers, and add the warm rim light from P8-09 so they read on dark floors.
3. **Strengthen young vs adult for single-heir viewing**: a shorter cape the young heir "grows into", a bigger head ratio, and a distinct gait (a bouncier bob for the young, a heavier one for the old) layered on the shared clips.
4. **Put a close-up in the chest clip** (O5) and in the family tree and heir-handoff screens, where faces can do the "same nose, older" work.
5. **Swap in the real heir early**: the `.glb` files drop into `player/` as is (one draw call, clips named `idle`, `walk`, `dash`, `attack`). Smooth the hip and shoulder weights before the dash is polished.

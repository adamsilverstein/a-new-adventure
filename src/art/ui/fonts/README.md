# Interface fonts

Both families are under the SIL Open Font License 1.1, which allows bundling and changing them. The licences are beside the files, and the pause menu's credits name both.

| File | Bytes | From | Used for |
|---|---|---|---|
| `grenze-gotisch-700.woff2` | 9452 | [Grenze Gotisch](https://github.com/google/fonts/tree/main/ofl/grenzegotisch), Omnibus-Type, fixed at weight 700 | Names and headings, never small text |
| `alegreya-sans-500.woff2` | 14632 | [Alegreya Sans](https://github.com/google/fonts/tree/main/ofl/alegreyasans) Medium, Juan Pablo del Peral (Huerta Tipográfica) | All other text |
| `alegreya-sans-700.woff2` | 14648 | Alegreya Sans Bold | Buttons, numbers, labels |

Neither licence reserves a font name, so the cut-down files keep theirs. Cut to printable ASCII, the no-break space, the multiplication sign, the bullet and the four arrows, which is every character the game's strings use. `fonts.test.ts` reads each file's character map and fails when a string needs one it lacks.

To cut them again, with [fonttools](https://github.com/fonttools/fonttools) and brotli:

```sh
fonttools varLib.instancer "GrenzeGotisch[wght].ttf" wght=700 -o gg700.ttf
pyftsubset gg700.ttf --unicodes="U+0020-007E,U+00A0,U+00D7,U+2022,U+2190-2193" --layout-features=kern,liga,lnum,tnum --name-IDs=0,1,2,13,14 --flavor=woff2 --output-file=grenze-gotisch-700.woff2
```

They load with `font-display: swap`, so the page never waits for them.

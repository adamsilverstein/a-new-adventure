<!-- Generated from interview.db by interview.py export on 2026-11-02. Regenerate rather than edit. -->

# Open questions and contradictions


## Open items

- [ ] O1: Measure real agent leverage during the prototype: director hours in vs shipped, tested features out. Assumed ~100x. (blocked on: P0-02) First measure, M1 + M2: [17-leverage-m1-m2.md](17-leverage-m1-m2.md), an estimate until director time is logged (D38).
- [x] O2: Consider a two-week jam-scale project before or alongside the prototype to exercise the full ship pipeline (build, store page, upload) with agents. (blocked on: P0-04) Answered by M2: the itch build deploys on every merge to main. A Steam pipeline dry run before the Steam port is [#191](https://github.com/adamsilverstein/a-new-adventure/issues/191).
- [x] O3: Decide the policy for AI art in Steam store assets (capsule, screenshots) before the Steam port; disclosure is mandatory and capsule backlash is documented. (blocked on: P0-11) -> D43
- [x] O4: Scope of the runtime AI: what exactly does the LLM decide (world-state changes between generations, text/lore, NPC dialogue, quests) versus what is authored or rule-based? (blocked on: P1-05) -> D4
- [ ] O5: Character art must show family resemblance and age at readable scale in 2D (clip P1-13). Check feasibility and whether the clip needs a close-up or portrait view. (blocked on: P8-08)
- [ ] O6: Name the visual and setting comparable (and confirm a third comparable, e.g. Rogue Legacy as the heir contrast) (blocked on: P8-08)
- [ ] O7: Play or watch Rogue Legacy (1 and 2) to confirm it as the closest competitor and look up its sales; the designer does not know it well (blocked on: P2-07). Research and videos to watch: [../research/rogue-legacy.md](../research/rogue-legacy.md); stays open until the designer has watched.
- [ ] O8: Stranger test the hook 'the kingdom remembers' with three roguelite players who do not know the designer (e.g. r/roguelites, a Hades/Rogue Legacy Discord); record their words (blocked on: P2-10) An AI proxy playtest stood in for it at the M2 gate (D45, [../../docs/playtest/sessions/gate.md](../../docs/playtest/sessions/gate.md)); stays open until human strangers play.
- [ ] O9: Revisit offered-power choices (Hades-style boons) after the prototype if runs lack decisions (blocked on: P3-20)
- [ ] O10: Design the Steam capsule (single image, colours, thumbnail readability); candidate is a still from the grandfather's-chest clip (blocked on: P8-08) Source chosen: an in-game render of the grandfather's-chest scene in the painted set-piece look (D46); stays open for the design itself.
- [ ] O11: Designer directive (sitting 6): the game must be SUPER FUN. Fun is proven only by play: the prototype gate and playtests must test fun directly, with strangers, before content is built. (blocked on: P3-20)
- [ ] O12: Difficulty blindness: add simple run telemetry (death spots, run length, banking rate) to the prototype and tune from stranger playtests (blocked on: P4-02)

## Contradictions

- [x] C1: D2 browser-first launch vs P1-05 runtime local LLM drives story evolution: Local LLM inference in the browser needs WebGPU and a model download of hundreds of MB to several GB, which conflicts with a low-friction browser game. Needs a reconciliation: which LLM runs where, and what happens on devices that can't run it. -> D5
- [x] C2: P1-05a vs P2-06: D4/D5 scope runtime AI to place changes via authored states, optional download. P2-06 claims AI makes evolution, magic and encounters more intelligent than any previous game - wider reach, and 'transformative' sits oddly with 'optional'. -> D10
- [x] C3: P3-02 vs P1-10: No talk verb, but the troll that remembers (P1-10) and runtime AI dialogue (D4) need a way to converse. -> D16

# The M3a check

One sitting of about an hour: 5 min prep, 30 to 45 min play, 10 min export and score. Then a call: **go** to the castle (M3b), **fix** one thing and re-check, or **cut** the castle and go to the sealed chamber (M3c). Issue [#291](https://github.com/adamsilverstein/a-new-adventure/issues/291); the rule is the brief's [M3a check](../../planning/game-design/15-m3-brief.md#m3a-check-the-gate).

The question ([brief](../../planning/game-design/15-m3-brief.md#the-question)): **does the hook hold up in a second region, where a family's choices have bigger and longer consequences?**

Nothing has to merge first. What to know before you start is in [m3a-open-items.md](m3a-open-items.md). Checked against `main` at bf4498e on 2026-12-22.

## Quick start

1. Open the [itch page](https://adamsilverstein.itch.io/a-new-adventure), signed in as its owner (visitors are asked for a password), in the browser you played in before.
2. Pause (Escape), Settings tab, Kingdom: your generation and heir. **Is the forest seal broken?** If it is, the Map tab says "Next: break the river seal" and the village stone offers "Travel to the seal". If not, see [the forest leg](#the-forest-leg). If it says "Every seal is broken", or an earlier heir has met the troll, see [a kingdom that is further along](#a-kingdom-that-is-further-along).
3. Reload, export telemetry, clear it ([how](#telemetry-in-this-order)), and don't reload again.
4. Play [two or three heirs](#2-play-by-heir).
5. Export, [score](#5-score-go-fix-or-cut), and give one estimate of your M3a time.

## 1. Prep (5 min)

- **Build:** every merge to `main` redeploys, so nothing should merge while you play. This prints the commit itch has, and should say `success`. Write it on the sheet:

  ```sh
  gh run list --workflow deploy.yml --branch main --limit 1 --json headSha,conclusion
  ```
- **One tab only,** and not a private window: a second tab makes the first one's save stale, and a private window loses the kingdom.
- **Settings:** Assist at its defaults (game speed 100%, damage taken 100%), sound on. The export doesn't record settings, and hits per room mean nothing with damage changed.
- **Sheet:** copy [observation-sheet.md](observation-sheet.md) to `sessions/M3A-D.md`. Skip section C; use the [river rows](#4-the-river-rows-for-the-sheet). Switching away from the game's tab pauses it, so you can take notes.

### Telemetry, in this order

The export holds the last 30 sessions in this browser and the targets pool every run in it, so forest runs must not be in it.

1. Reload the page. This closes any forest session into storage.
2. Export it to keep it: Pause, Settings tab, Playtest, Export telemetry. (F8 does the same; on a Mac it's fn+F8.)
3. Clear it. The game runs in a frame, so in the devtools console switch the context dropdown from `top` to the game's frame (its page is `index.html`, not itch.io), then run `__game.do('clearTelemetry')`. It leaves the kingdom alone.
4. Don't reload before you play: that would write the old open session back.

### The forest leg

Only if the forest seal isn't broken. About 20 to 40 min, best a day before: the stag, then the seal at seal-stone. It's also your baseline for "at least as fun as the forest". If time is short, `__game.do('enterRoom', 'guardian-glade')` in the game frame's console skips the walk to the stag. You're through when the caption says "The west door stands open to the river".

### A kingdom that is further along

What matters is the troll, not the river seal: criterion 2 needs a troll that still asks its toll. In the game frame's console (the context switch in step 3 above):

```js
__game.kingdom.guardians.troll?.lastOutcome
```

| It prints | Do |
|---|---|
| `spared`, `passed` or `slain` | The toll and the choice are gone. **Start a fresh kingdom in another browser or browser profile**, so yours is kept. Play [the forest leg](#the-forest-leg) there first (20 to 40 min, less with the skip), then do the telemetry steps there |
| Anything else (`undefined`, `null`, `paid`) | Play on: the troll still asks 30 coins. This holds even if the river seal is broken and the Map tab says "Every seal is broken. The road is yours to wander." After `paid`, the next heir is asked again and is already a memory heir. If your current heir is the one who paid, let them fall first |

Don't use New kingdom in the Settings tab for this: it erases every heir, the bank and the changes for good.

## 2. Play, by heir

30 to 45 minutes in all. Play as a player would: no console from here on. **A run ends only when the heir falls.** Once an heir has dealt with the troll and seen the far bank, pick a fight, so the next heir comes while there's time. Stop once the memory heir has seen the bridge, or at 45 minutes.

| Heir | Aim | Watch for |
|---|---|---|
| 1 | Village stone to seal-stone, the west door to willow-gate, pick a bank, reach the troll. Its toll is 30 coins | The first river room against the forest. Which way at willow-gate, and why. Is sending a bolt back a new verb or a chore? **Is it too easy?** At the bridge: did you stop and weigh paying against fighting? |
| 2 | If heir 1 met the troll, go back to the bridge: this is the memory heir. If not, read the card and the note, and reach the troll | The troll's memory: it names who paid, stands aside after a spare, or is a cairn, a fallen bridge and the ford after a slay. Did that change how you came at the bridge? Did a door's tell pull you in, or were you just passing? |
| 3, if time | The memory heir if heir 2 met the troll first, else the other bank | Does the second bank feel like more game? |

The river's own turn (a flood) comes three heirs after the first one to set foot in a river room, so you'll see it only if your seal-breaker already went through the west door.

## 3. Export and read it off

Pause, Settings tab, Playtest, Export telemetry. If no file arrives from itch's frame, use Copy telemetry and paste it into a file. Save it as `sessions/M3A-D-telemetry.json`. Fields are in [telemetry.md](telemetry.md#the-river-m3a); targets are the [brief's](../../planning/game-design/15-m3-brief.md#difficulty-targets-for-m3a).

| Measure | Target | Where in the export |
|---|---|---|
| Run length | 10-15 min median | `targets[]` `run-length` |
| River runs before the troll | 2-4 | `targets[]` `river-runs-before-troll` |
| Hits per river room, first visit | 0.8-2 | `targets[]` `river-hits-first-visit`; by room, `river.hitsPerRoom` |
| Troll fight | Kneels in 25-45 s, 2+ slams, 1+ stuck club, half the hearts left | `targets[]` `troll-fight-length`, `troll-fight-shape` |
| Troll outcome; toll or fight | Two of spare, slay, pay; neither toll nor fight above 80% (both need several players) | `targets[]` `troll-outcomes`, `toll-or-fight` |
| Stop and think at the troll | No number | In `sessions[].runs[]`: from the troll's `guardian.encounters[].msIntoRun` (`guardianId: 'troll'`) to the first `guardian.tolls[].msIntoRun` or `guardian.fights[].startedMs` |
| Bolts sent back | Every run that met a perched caster | `targets[]` `deflects-per-run` |
| Changed river rooms entered | Every heir with river changes | `targets[]` `river-changed-rooms-entered` |

**Reading the hits.** You know the game, so your number may well be low: the script's practised heir took 0.05 hits a room, its new one about 0.5. Below 0.8 is not proof the river is too easy; your own read decides. If you say it is, or it's too hard, the options are ready in [19-river-difficulty.md](../../planning/game-design/19-river-difficulty.md).

## 4. The river rows for the sheet

Add under the sheet's section B, in place of C.

| | |
|---|---|
| Build (commit) | |
| Route at willow-gate, per heir | south bank / islands |
| First perched caster, first bolt sent back | __:__ / __:__ |
| Changed river rooms, per heir, and whether you went in on purpose | |
| The troll: arrived __:__, chose __:__, what you chose and why | |
| The next heir's meeting: what the troll or the bridge remembered | |
| River vs forest, in a sentence | |
| River difficulty: too easy / right / too hard, and which rooms | |
| Your M3a time, one overall estimate in hours (direction, PRs, merges, listening, this check) | |

## 5. Score: go, fix or cut

| # | Criterion | Read from | Met? |
|---|---|---|---|
| 1 | The river is at least as fun as the forest | Your read | |
| 2 | The troll choice made you stop and think | Your read, backed by the seconds | |
| 3 | At least two troll outcomes across sessions and the bot runs | The smoke test plays paid, spared and slain. Note your own too | yes |
| 4 | At least one changed river room entered per heir | `targets[]` `river-changed-rooms-entered` | |
| 5 | No Blocks from QA | [M3A-QA.md](../M3A-QA.md): none, and both Highs fixed in [#337](https://github.com/adamsilverstein/a-new-adventure/pull/337). The later sweep, [#407](https://github.com/adamsilverstein/a-new-adventure/issues/407), found no blockers | yes |
| 6 | M3a director time at or under about 20 h | Your one estimate. The review sheets stay blank (decided 2026-12-22) | |

- **Go to M3b:** all six met.
- **Fix, then go:** one misses. Name it, fix it in a short wave, re-check.
- **Cut the castle:** director time well over 20 h, or the river isn't worth a second region of the same size. Go to M3c and the three-seal game.

A missed target from section 3 is tuning work, not a gate miss on its own.

## With a stranger, if you find one

Optional (D39). Use the M2 kit unchanged: [session-script.md](session-script.md) word for word, [observation-sheet.md](observation-sheet.md) as `sessions/M3A-S1.md` with the river rows, their export as `sessions/M3A-S1-telemetry.json`. Add one question after the six: **"Tell me about the troll."** A fresh kingdom has to break the forest seal first, so plan 90 minutes.

## 6. Record it (Claude can do this from your sheet)

**The decision is D50.** D49 is the audio direction, but it was written straight into [10-decision-log.md](../../planning/game-design/10-decision-log.md) and the interview database stops at D48. Copy D49 in first, or the tool gives the check D49's number. Rehearsed on a copy of the database on 2026-12-22.

```sh
python3 - <<'PY'
import re, sqlite3, subprocess
DB = 'planning/interview/interview.db'
assert sqlite3.connect(DB).execute('SELECT MAX(id) FROM decisions').fetchone()[0] == 48, 'D49 is already in, or something else is'
text = open('planning/game-design/10-decision-log.md').read().split('## D49: ')[1].split('\n## D')[0]
part = lambda name: re.search(rf'\*\*{name}:\*\* (.*)', text)[1]
subprocess.run(['python3', 'planning/interview/tools/interview.py', '--db', DB, 'decide', '--area', 'audio',
    '--title', text.split('  (')[0], '--decision', part('Decision'), '--rationale', part('Rationale'),
    '--alternatives', part('Alternatives considered'), '--consequences', part('Consequences'), '--status', 'accepted'], check=True)
db = sqlite3.connect(DB)
db.execute("UPDATE decisions SET created_at = '2026-12-03' WHERE id = 49")
db.commit()
PY
```

Then record the check, on a branch. This is the whole recipe: don't follow [recording-the-gate.md](recording-the-gate.md) as well, because its later steps are for the M1 gate (it resolves open items against D27 and closes #14).

```sh
python3 planning/interview/tools/interview.py session --notes "M3a check: Adam's session"
python3 planning/interview/tools/interview.py decide \
  --area production \
  --title "M3a check: <go / fix <the miss> / cut the castle>" \
  --decision "<Go to M3b / Fix <the one miss>, then re-check / Cut the castle: M3c next, three seals>. River vs forest: <...>. Troll: <outcome>, <stopped to think: yes/no>. Changed river rooms entered: <n of n heirs>. Director time for M3a: <h>, one overall estimate." \
  --rationale "Designer's check (<date>) on itch build <sha>, <n> river heirs in <min> min. Run length median <min>; river hits per room <x> (target 0.8-2), felt <too easy / right / too hard>; troll fight <s> s to the kneel; troll outcomes seen <list>. Notes in docs/playtest/sessions/M3A-D.md." \
  --alternatives "<the two calls not made>" \
  --consequences "<Write the M3b brief, sized by the director time / the fix wave / the M3c brief>. Tuning: <missed targets>." \
  --status accepted
python3 planning/interview/tools/interview.py session --close
python3 planning/interview/tools/interview.py export --out planning/interview/export
```

**Don't regenerate the planning docs from the export.** That would drop notes written by hand into the decision log (D47) and the open questions (O1, O2, O7, O8, O10). Copy the new D50 block from `planning/interview/export/decisions.md` to the end of `10-decision-log.md` instead.

Then:

- Add one row to [director-log.md](../director-log.md): the date, "M3a overall", the minutes, "estimate".
- In [WORKING-PLAN.md](../../planning/game-design/WORKING-PLAN.md), bump the header's version and add after "M2 gate result":

  ```markdown
  ## M3a check result (D50)
  The river and ruined bridge ([15](15-m3-brief.md)), played on itch at <sha>: <n> river heirs in <min> minutes. **<Go to M3b / Fix <...> / Cut the castle>.**
  - **River vs forest:** <one line>.
  - **The troll:** <outcome>; <did it make Adam stop and think>; the next heir met <what it remembered>.
  - **Changes:** <n of n> heirs entered a changed river room.
  - **Numbers:** run length <min> median (10-15), river hits per room <x> (0.8-2), troll to the kneel <s> s (25-45).
  - **Director time, M3a:** <h>, estimated, against about 20 h.
  - **Next:** <M3b brief / the fix wave and re-check / M3c brief>.
  ```
- Snapshot the plan, export again and commit:

  ```sh
  python3 planning/interview/tools/interview.py snapshot --version v1.4-m3a-check --file planning/game-design/WORKING-PLAN.md
  python3 planning/interview/tools/interview.py export --out planning/interview/export
  git add planning/interview planning/game-design docs/playtest/sessions docs/director-log.md
  git commit -m "Record the M3a check" -m "<the call, and why>"
  ```
- Open a PR. Once it merges, tick [#291](https://github.com/adamsilverstein/a-new-adventure/issues/291)'s box with a link to the commit.

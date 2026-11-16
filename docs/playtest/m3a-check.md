# The M3a check

One session of about 60 minutes in all (5 prep, 30 to 45 play, 10 export and score), then a call: **go** to the castle (M3b), **fix** one thing and re-check, or **cut** the castle and go to the sealed chamber (M3c). Recording the call is about 10 more minutes, any time after. Issue [#291](https://github.com/adamsilverstein/a-new-adventure/issues/291); the rule is the brief's [M3a check](../../planning/game-design/15-m3-brief.md#m3a-check-the-gate).

The question ([brief](../../planning/game-design/15-m3-brief.md#the-question)): **does the hook hold up in a second region, where a family's choices have bigger and longer consequences?**

Before you play, clear what you want from [m3a-open-items.md](m3a-open-items.md). The ones that change the session itself: the audio PRs, the QA fix PRs (#338, #344), and the forest seal.

```mermaid
flowchart LR
    F{Forest seal<br/>broken?} -- no --> FO[Forest leg<br/>20-40 min, a day before]
    F -- yes --> P
    FO --> P[Prep, 5 min<br/>version, reload, export, clear]
    P --> H1[Heir 1, play 30-45 min in all<br/>to the troll if you get there]
    H1 --> H2[Heir 2<br/>the troll, or its memory]
    H2 --> H3[Heir 3 if time<br/>the memory, or a bonus]
    H3 --> X[Export and score<br/>10 min]
```

The heirs share 30 to 45 minutes of play; stop after the memory heir if you've seen it, and at 45 wherever you are.

## 1. Prep (5 min)

- **Where:** the current itch build, the page linked in [ITCH-PAGE.md](../ITCH-PAGE.md). Play it there, not locally: nothing has played the published page yet.
- **Which build:** the version on itch is the short commit SHA (`--userversion` in [deploy.yml](../../.github/workflows/deploy.yml)). Read it on the itch dashboard (Edit game, Uploads, the `html5` upload) or with `butler status adamsilverstein/a-new-adventure:html5`. Check it against `gh run list --workflow deploy.yml --branch main --limit 1` (the last deploy, which should be `success`) and, after a `git fetch`, `git log -1 --format=%h origin/main`. Every merge to `main` redeploys, so write the version on the sheet.
- **Same browser as your earlier itch play**, so your kingdom carries over: Pause, the Settings tab, the Kingdom section shows the generation and heir. Not a private window: closing it loses the kingdom and the telemetry.
- **The console on itch.** The game runs in a cross-origin frame, so `__game` is undefined until you switch the devtools console's context dropdown from `top` to the game's frame (the one whose page is the game's `index.html`, not itch.io).
- **Telemetry baseline, in this order.** The export holds the last 30 sessions in this browser and the targets pool every run in it, so forest runs must not be in it.
  1. Reload the page (this closes any forest session into storage).
  2. Export it to keep it: Pause, Settings tab, Playtest section, Export telemetry. On a Mac, F8 is the media key, so use the menu or fn+F8.
  3. In the console (game frame), `__game.do('clearTelemetry')`. It clears stored sessions only, not the kingdom.
  4. Don't reload again before you play: the session that's open now is the check's. (Clearing and then reloading would write the old open session back.)
- **Settings:** Assist at its defaults (game speed 100%, damage taken 100%), sound on. The export has no settings field, and hits per room mean nothing with damage changed ([telemetry.md](telemetry.md#difficulty-targets)).
- **Sheet:** copy [observation-sheet.md](observation-sheet.md) to `sessions/M3A-D.md`. Skip section C; use the river table in [section 4](#4-the-river-rows-for-the-sheet) instead. Start a timer: director minutes count (D38).

**If the forest seal isn't broken yet,** play the forest first, a day before: the stag, then the seal at seal-stone. It's also your baseline for "at least as fun as the forest". If time is short, `__game.do('enterRoom', 'guardian-glade')` in the game frame's console skips the walk to the stag. You're through when the seal's caption says "The west door stands open to the river", and the village stone's prompt reads "Travel to the seal" ([#337](https://github.com/adamsilverstein/a-new-adventure/pull/337)).

## 2. The 30 to 45 minutes of play, by heir

Play as a player would: no console from here on. **A run ends only when the heir falls.** Once a heir has dealt with the troll and seen the far bank, don't explore: go and pick a fight, so the next heir comes while there's time.

| Heir | Aim | Watch for |
|---|---|---|
| Heir 1 | Waystone to seal-stone, the west door to willow-gate, pick a bank. Meet a perched caster (the deflect hint shows). Integration's script took almost no hits on the way, so expect to reach the troll | Q3: the first river room against the forest; which way you go at willow-gate and why; does the deflect feel like a new verb or a chore? Q1 at the deck: did you stop, talk, weigh the 30 coins against the fight? Pay, fight, spare, slay or walk away |
| Heir 2 | If heir 1 met the troll, this is the memory heir: go back to the bridge. If not, read the card and the note, follow a changed river room if one calls you, and reach the troll | Q1: the troll's memory (names who paid, friendly after a spare, or a cairn, a fallen bridge and the ford after a slay). Did it change how you came at the bridge? Q2: did a door tell pull you, or were you just passing? |
| Heir 3, if time | The memory heir if heir 2 met the troll first; otherwise a bonus run on the other bank | Q2 and Q3 again: does the second bank feel like more game? |

**The river's own turn** (the flood) comes to the third heir after the first one to set foot in a river room (`riverReachedIn` in `generation/index.ts`, `RIVER_TURN_EVERY` in `generation/region.ts`). If your seal-breaker stepped through the west door, that's heir 3 here; if not, heir 4, after the check.

## 3. Export and read it off (10 min, with scoring)

Export (Pause, Settings tab, Playtest, Export telemetry; fn+F8 on a Mac). If no file arrives from itch's frame, use Copy telemetry and paste it into a file. Then save it as `sessions/M3A-D-telemetry.json`. Field meanings are in [telemetry.md](telemetry.md#the-river-m3a); the ones the check uses:

| Measure | Target ([brief](../../planning/game-design/15-m3-brief.md#difficulty-targets-for-m3a)) | Where in the export | Feel it as |
|---|---|---|---|
| Run length | 10-15 min median | `targets[]` `run-length`; `runs[].activeMs` | Did a run feel like a sitting's chunk, or did it drag or end at once? |
| River runs before the troll | 2-4 | `targets[]` `river-runs-before-troll` | Was the troll earned? |
| Hits per river room, first visit | 0.8-2 (forest 0.5-1.5) | `river.hitsPerRoom`, `targets[]` `river-hits-first-visit` | Harder than the forest? The script read it gentler (0.5); yours settles it |
| Troll fight | Kneels in 25-45 s, 2+ slams, 1+ stuck club, half the hearts left | `river.troll[].fights[]`: `kneelMs`, `moves`, `heartsAtKneel`; `targets[]` `troll-fight-length`, `troll-fight-shape` | Long enough to read the slam, short enough not to grind? |
| Troll outcome | At least two of spare, slay, pay across players | `river.trollResults`, `river.troll[].result`, `targets[]` `troll-outcomes` | |
| Toll or fight | Some pay, some fight: neither above 80% | `river.toll`, `targets[]` `toll-or-fight` (needs several players) | |
| Stop and think at the troll | No number in the brief | In `sessions[].runs[]`, seconds from the troll's `guardian.encounters[].msIntoRun` (filter on `guardianId: 'troll'`; the stag is in there too) (set as the heir enters its room) to the first `guardian.tolls[].msIntoRun` or `guardian.fights[].startedMs`; talks in `story.talksByNpc.troll` | Did you pause on purpose? |
| Deflects | At least one per run after a perched caster | `river.deflects`, `targets[]` `deflects-per-run` | |
| Changed river rooms entered | Every heir with river changes enters one | `river.changedRooms`, `targets[]` `river-changed-rooms-entered` | |

## 4. The river rows for the sheet

Add under the sheet's section B, in place of C.

| | |
|---|---|
| Build (itch version) | |
| Route at willow-gate, per heir | south bank / islands / ford |
| First perched caster, first deflect | __:__ / __:__ |
| River changes seen, per heir, and whether you went in on purpose | |
| The troll: arrived __:__, chose __:__, what you chose and why | |
| The next heir's meeting: what the troll or the bridge remembered | |
| River vs forest, in a sentence | |
| Director minutes (prep + play + scoring) | |

## 5. Score: go, fix or cut

The brief's criteria. Mark each.

| # | Criterion | Read from | Met? |
|---|---|---|---|
| 1 | The river is at least as fun as the forest | Your read, row "River vs forest" | |
| 2 | The troll choice made you (or the stranger) stop and think | Your read, backed by the stop-and-think seconds | |
| 3 | At least two troll outcomes across sessions and the bot runs | Met by the brief's words: the smoke test plays paid, spared and slain. Scripted to, so note your own outcome too | yes |
| 4 | At least one changed river room entered per heir | `targets[]` `river-changed-rooms-entered` | |
| 5 | No Blocks from QA | [M3A-QA.md](../M3A-QA.md): 0 Blocks; both Highs fixed in #337 | yes |
| 6 | M3a director time at or under about 20 h | [director-log.md](../director-log.md) total plus this session plus your estimate of direction, PRs, merges and listening | |

- **Go to M3b:** all six met.
- **Fix, then go:** one misses. Name the one thing, fix it in a short wave, re-check.
- **Cut the castle:** director time well over 20 h, or you judge the river not worth a second region of the same size. Go to M3c and the three-seal game.

Missed design targets from section 3 are tuning work, not a gate miss on their own; list them under Consequences.

## Short variant: with a stranger

D39 asks for a returning #34 stranger, but #34 ran as an AI proxy (D45), so there is no human to return; any human is new, as in [#216](https://github.com/adamsilverstein/a-new-adventure/issues/216). Run them with the M2 kit unchanged: [session-script.md](session-script.md) word for word, [observation-sheet.md](observation-sheet.md) as `sessions/M3A-S1.md` with the river rows above, their export as `sessions/M3A-S1-telemetry.json`. Add one question after the six: **"Tell me about the troll."** The build can't start a stranger at the river: a fresh kingdom has to break the forest seal first, so plan 90 minutes, or score them on the forest alone if they never get there.

## 6. Record it

The decision goes in the interview database as D49, following [recording-the-gate.md](recording-the-gate.md) (open a session, `decide`, export, regenerate `10-decision-log.md`). Fill the blanks:

```sh
python3 planning/interview/tools/interview.py decide \
  --area production \
  --title "M3a check: <go / fix <the miss> / cut the castle>" \
  --decision "<Go to M3b / Fix <the one miss>, then re-check / Cut the castle: M3c next, three seals>. River vs forest: <...>. Troll: <outcome>, <stopped to think: yes/no>. Changed river rooms entered: <n of n heirs>. Director time for M3a: <h>." \
  --rationale "Designer's check (<date>) on itch build <sha>, <n> river heirs in <min> min<, plus one stranger>. Run length median <min>; river hits per room <x> (target 0.8-2); troll fight <s> s to the kneel; troll outcomes seen <list>. Notes in docs/playtest/sessions/M3A-D.md." \
  --alternatives "<the two calls not made>" \
  --consequences "<Write the M3b brief, sized by the measured director time / the fix wave / the M3c brief>. Tuning: <missed targets>. O1: <director hours logged so far>." \
  --status accepted
```

Then in [WORKING-PLAN.md](../../planning/game-design/WORKING-PLAN.md), bump the header to the next version and add after "M2 gate result":

```markdown
## M3a check result (D49)
The river and ruined bridge ([15](15-m3-brief.md)) shipped to itch at <sha>. Adam played <n> river heirs in <min> minutes<, and one stranger>. **<Go to M3b / Fix <...> / Cut the castle>.**
- **River vs forest:** <one line>.
- **The troll:** <outcome>; <did it make him stop and think>; the next heir met <what it remembered>.
- **Changes:** <n of n> heirs entered a changed river room.
- **Numbers:** run length <min> median (10-15), river hits per room <x> (0.8-2), troll to the kneel <s> s (25-45).
- **Director time, M3a:** <h> against about 20 h.
- **Next:** <M3b brief / the fix wave and re-check / M3c brief>.
```

Then tick [#291](https://github.com/adamsilverstein/a-new-adventure/issues/291)'s box with the commit.

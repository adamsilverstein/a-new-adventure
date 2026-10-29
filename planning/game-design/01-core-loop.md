# 01 Core loop

## Verbs

| Verb | Notes | Source |
|---|---|---|
| Move, dash | Snappy, a little bounce; dash crosses gaps | P3-02, P8-01 |
| Attack, cast | One weapon attack; spells come only from found magic items | P3-02, D11 |
| Interact | Chests, doors, keys, levers, teleport spots, **and talking** | P3-02, D16 |

**The one verb is explore** (D14): move into unknown space and open things. Fighting serves it. Inheriting is what happens to it between lives.

**The toy** (P3-15): dash and smash. Pots and crates burst into loot, doors kick open, debris flies. It must be fun with no goals at all. The prototype tests this first.

## The loop (D15)

```mermaid
flowchart LR
    subgraph Room["Room loop, 30-90 s"]
        E[Enter] --> F[Fight or solve] --> L[Loot] --> O[Open the way on] --> E
    end
    subgraph Run["Run, 10-15 min"]
        H[Leave home] --> R[Read what changed] --> Room --> C{Push on<br/>or bank?}
        C -- push --> Room
        C -- bank --> B[Return home: loot passes to heir]
        Room -- die --> D[Relic left where you fell]
    end
    subgraph Gen["Generation"]
        D --> I[Heir inherits banked items and deeds]
        B --> I
        I --> K[Kingdom shifts to new authored states] --> H
    end
    K -. key pieces from each region .-> S[Break the seals -> the sealed treasure]
```

## Run shape (P3-25)

| Minutes | What happens |
|---|---|
| 0-3 | Generation card (3 s), heir steps out of the family house, opens the inherited chest, sees what changed in the village |
| 3-10 | Push into a region: rooms, fights, finds |
| 10-15 | Push-or-bank climax near a guardian or seal. Usually death, sometimes a banked return |

A sitting is 3-4 runs, 30-60 minutes (D8, P3-06). The generational handoff is the one-more-run hook.

## First minute

- **0-3 s:** generation card ("Generation 1: Aldric, son of no one").
- **Under 10 s:** control at once; the first door, chest or enemy is visible (P3-01).
- **Under 30 s:** **first reward**: the inherited chest holds an ancestor's item that works immediately, plus a note in an ancestor's hand. First question planted: *who left this?* (P3-19, P6-17)

## Decisions inside a run

- **Repeated choice:** push on with what you carry, or head back so finds pass safely to the heir (P3-14). This is also the story's central tension, greed against legacy (P6-13).
- **Strategic action:** route for the bank. Plan a way home or to a teleport spot before getting greedy (P3-04).
- **Preparation is knowledge, not loadout:** read what changed, then choose the route (P3-10).
- **No build choices** (D11). Growth is automatic; magic items just work. Hades-style boon picks are parked until after the prototype (O9). *Biggest tension (P10-07): with no build choices, push-or-bank and combat carry every decision.*

## Systems summary

| System | Design | Source |
|---|---|---|
| Players | Single player against the world | P3-16 |
| Resources | Health (the run clock) and carried, unbanked loot (what's at risk). No managed economy | P3-17 |
| Skill | Memory of the persistent map and reading what changed; combat timing second | P3-12 |
| Place | Generational terrain changes tactics: collapsed bridge, flooded hall, rebuilt wall | P3-11 |
| Randomness | Fills, not layout: enemy mixes, drops, which authored state a place moves to | P3-13 |
| Hidden info | Changes are unseen until visited. The player remembers what young NPCs forgot; long-lived witnesses remember too | P3-18 |
| Enemies (region 1) | Melee rusher, ranged caster, tank, swarm, plus one remembering guardian | P3-22 |
| Modes | ~95% real-time play; a map that remembers each generation's finds; a family tree or chronicle between runs | P3-09 |
| Goals | Key pieces in each region open the seals; the sealed treasure is the ultimate goal | P3-07, P3-08 |
